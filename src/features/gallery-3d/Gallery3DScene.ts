import * as THREE from 'three'
import {
  buildWallSlots,
  cameraPositionAndTarget,
  curvedWallOffsetZ,
  easeOutExpo,
  findSlotForItem,
  FOCUS_GLIDE_DURATION,
  getAdjacentPopulatedSlot,
  getFocusPose,
  getWalkPose,
  INNER_PRINT_R,
  interpolateFocusPose,
  INTRO_CAMERA_DURATION,
  isNearPopulatedSlots,
  OUTER_PRINT_R,
  PRINT_H,
  PRINT_W,
  PRINT_Y,
  RING_INNER_R,
  RING_OUTER_R,
  shortestAngleNear,
  SMALL_SCREEN_QUERY,
  stepExponentialFollow,
  stepSlotTarget,
  WALK_TAU,
  WALL_HEIGHT,
  walkOffset,
  type CameraPose,
  type SlotMeta,
} from './galleryMath'
import {
  createBlankCanvasTexture,
  createFloorTexture,
  createFramedStripTexture,
  createGlowTexture,
  createInnerPillarTexture,
  createOuterWallTexture,
  createPlaqueLabelTexture,
  createShadowTexture,
  loadImageElement,
} from './textures'
import type { Gallery3DItem } from './types'

export interface PillState {
  visible: boolean
  x: number
  y: number
}

export interface Gallery3DSceneCallbacks {
  onFocusChange: (slot: SlotMeta | null) => void
  onOpenFocused: (itemIndex: number, rect: DOMRect) => void
  onPillChange: (pill: PillState) => void
  onAssetsReady: () => void
  onCursorChange?: (cursor: 'grab' | 'grabbing' | 'pointer') => void
  onAwayFromPhotosChange?: (away: boolean) => void
}

interface SlotHandle {
  meta: SlotMeta
  group: THREE.Group
  printMesh: THREE.Mesh
}

interface GlideState {
  from: CameraPose
  to: CameraPose
  startTime: number
  duration: number
  mode: 'focus' | 'unfocus'
  targetSlot: SlotMeta | null
}

function createBentGlowGeometry(radius: number, sign: 1 | -1): THREE.PlaneGeometry {
  const geom = new THREE.PlaneGeometry(1.75 * PRINT_W, 1.6 * PRINT_H, 32, 1)
  const pos = geom.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    pos.setZ(i, curvedWallOffsetZ(x, radius, sign))
  }
  pos.needsUpdate = true
  return geom
}

export class Gallery3DScene {
  private readonly container: HTMLElement
  private readonly callbacks: Gallery3DSceneCallbacks
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene: THREE.Scene
  private readonly camera: THREE.PerspectiveCamera
  private readonly raycaster = new THREE.Raycaster()
  private readonly pointerNdc = new THREE.Vector2()
  private readonly smallScreenMql: MediaQueryList
  private readonly reducedMotionMql: MediaQueryList

  private readonly sharedGeometries: THREE.BufferGeometry[] = []
  private readonly sharedMaterials: THREE.Material[] = []
  private readonly sharedTextures: THREE.Texture[] = []
  private readonly dynamicTextures: THREE.Texture[] = []
  private readonly dynamicMaterials: THREE.Material[] = []

  private readonly printsRoot = new THREE.Group()
  private slotHandles: SlotHandle[] = []
  private printMeshes: THREE.Mesh[] = []

  private disposed = false
  private paused = false
  private rafId: number | null = null
  private lastFrameTime = 0
  private readySignaled = false
  private loadGeneration = 0

  private currentPose: CameraPose
  private walkTh: number
  private targetTh: number
  private focusedSlot: SlotMeta | null = null
  private glide: GlideState | null = null
  private introStartTime: number | null = null
  private introDone = false

  private isPointerDown = false
  private isDragging = false
  private dragStartX = 0
  private dragStartY = 0
  private dragStartTarget = 0
  private hoveredPrintMesh: THREE.Mesh | null = null
  private lastPointerClientX = 0
  private lastPointerClientY = 0
  private lastPillKey = ''
  private lastCursor: 'grab' | 'grabbing' | 'pointer' = 'grab'
  private lastAwayState = false

  constructor(container: HTMLElement, callbacks: Gallery3DSceneCallbacks) {
    this.container = container
    this.callbacks = callbacks
    this.smallScreenMql = window.matchMedia(SMALL_SCREEN_QUERY)
    this.reducedMotionMql = window.matchMedia('(prefers-reduced-motion: reduce)')

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.NoToneMapping
    this.renderer.domElement.style.display = 'block'
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100%'
    container.appendChild(this.renderer.domElement)

    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color('#22130D')
    this.scene.fog = new THREE.Fog('#22130D', 10, 46)

    const { width, height } = this.getViewportSize()
    this.camera = new THREE.PerspectiveCamera(
      width >= height ? 56 : 70,
      width / Math.max(1, height),
      0.05,
      100,
    )

    this.scene.add(new THREE.HemisphereLight(0xfffdf6, 0xe9cfa6, 1.55))
    this.scene.add(new THREE.AmbientLight(0xfff6e6, 0.55))

    const d = this.currentOffset()
    this.walkTh = d
    this.targetTh = d
    this.currentPose = getWalkPose(d, this.isSmallPortrait())

    this.buildRoom()
    this.scene.add(this.printsRoot)
    this.applyResize()
    this.applyCameraPose(this.currentPose)
    this.bindEvents()
    this.startLoop()
  }

  private getViewportSize() {
    const rect = this.container.getBoundingClientRect()
    return {
      width: Math.max(1, rect.width || window.innerWidth),
      height: Math.max(1, rect.height || window.innerHeight),
    }
  }

  private isSmallPortrait(): boolean {
    const { width, height } = this.getViewportSize()
    return this.smallScreenMql.matches && height > width
  }

  private isSmallScreen(): boolean {
    return this.smallScreenMql.matches
  }

  private isReducedMotion(): boolean {
    return this.reducedMotionMql.matches
  }

  private currentOffset(): number {
    return walkOffset(this.isSmallPortrait())
  }

  private buildRoom(): void {
    const outerTex = createOuterWallTexture()
    const innerTex = createInnerPillarTexture()
    const floorTex = createFloorTexture()
    const glowTex = createGlowTexture()
    const shadowTex = createShadowTexture()
    this.sharedTextures.push(outerTex, innerTex, floorTex, glowTex, shadowTex)

    const outerGeom = new THREE.CylinderGeometry(
      RING_OUTER_R,
      RING_OUTER_R,
      WALL_HEIGHT,
      160,
      1,
      true,
    )
    const outerMat = new THREE.MeshBasicMaterial({
      map: outerTex,
      side: THREE.BackSide,
    })
    const outerWall = new THREE.Mesh(outerGeom, outerMat)
    outerWall.position.y = WALL_HEIGHT / 2
    this.scene.add(outerWall)

    const innerGeom = new THREE.CylinderGeometry(
      RING_INNER_R,
      RING_INNER_R,
      WALL_HEIGHT,
      120,
      1,
      true,
    )
    const innerMat = new THREE.MeshBasicMaterial({
      map: innerTex,
      side: THREE.FrontSide,
    })
    const innerPillar = new THREE.Mesh(innerGeom, innerMat)
    innerPillar.position.y = WALL_HEIGHT / 2
    this.scene.add(innerPillar)

    const floorGeom = new THREE.CircleGeometry(RING_OUTER_R, 160)
    const floorMat = new THREE.MeshBasicMaterial({ map: floorTex })
    const floor = new THREE.Mesh(floorGeom, floorMat)
    floor.rotation.x = -Math.PI / 2
    this.scene.add(floor)

    const ceilingGeom = new THREE.CircleGeometry(RING_OUTER_R, 160)
    const ceilingMat = new THREE.MeshBasicMaterial({
      color: '#1C100A',
      side: THREE.BackSide,
    })
    const ceiling = new THREE.Mesh(ceilingGeom, ceilingMat)
    ceiling.rotation.x = -Math.PI / 2
    ceiling.position.y = WALL_HEIGHT
    this.scene.add(ceiling)

    const outerGlowGeom = createBentGlowGeometry(OUTER_PRINT_R, 1)
    const innerGlowGeom = createBentGlowGeometry(INNER_PRINT_R, -1)
    const glowMatFull = new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      depthWrite: false,
      fog: true,
      opacity: 1,
    })
    const glowMatSoft = new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      depthWrite: false,
      fog: true,
      opacity: 0.38,
    })

    const shadowGeom = new THREE.PlaneGeometry(1.25 * PRINT_W, 1.18 * PRINT_H)
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      fog: true,
    })

    const frameGeom = new THREE.BoxGeometry(PRINT_W + 0.07, PRINT_H + 0.07, 0.06)
    const frameMat = new THREE.MeshBasicMaterial({ color: '#B8893E' })

    const printGeom = new THREE.PlaneGeometry(PRINT_W, PRINT_H)
    const labelGeom = new THREE.PlaneGeometry(1.24, (1.24 * 260) / 640)

    this.sharedGeometries.push(
      outerGeom,
      innerGeom,
      floorGeom,
      ceilingGeom,
      outerGlowGeom,
      innerGlowGeom,
      shadowGeom,
      frameGeom,
      printGeom,
      labelGeom,
    )
    this.sharedMaterials.push(
      outerMat,
      innerMat,
      floorMat,
      ceilingMat,
      glowMatFull,
      glowMatSoft,
      shadowMat,
      frameMat,
    )
  }

  public async setItems(items: Gallery3DItem[]): Promise<void> {
    const gen = ++this.loadGeneration
    this.clearSlots()

    const maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy()
    const loadedImgs = await Promise.all(
      items.map((item) => loadImageElement(item.stripUrl).catch(() => null)),
    )

    if (this.disposed || gen !== this.loadGeneration) return

    try {
      await document.fonts.ready
    } catch {
      // Proceed even if font readiness API throws
    }

    if (this.disposed || gen !== this.loadGeneration) return

    const blankTex = createBlankCanvasTexture(maxAnisotropy)
    const blankMat = new THREE.MeshBasicMaterial({ map: blankTex })
    this.dynamicTextures.push(blankTex)
    this.dynamicMaterials.push(blankMat)

    const itemPrintTextures: THREE.CanvasTexture[] = items.map((_, i) => {
      const img = loadedImgs[i]
      if (img) {
        return createFramedStripTexture(img, maxAnisotropy)
      }
      const fallback = document.createElement('canvas')
      fallback.width = 64
      fallback.height = 64
      const fctx = fallback.getContext('2d')!
      fctx.fillStyle = '#3B2218'
      fctx.fillRect(0, 0, 64, 64)
      return createFramedStripTexture(fallback, maxAnisotropy)
    })

    const itemLabelTextures: THREE.CanvasTexture[] = items.map((item) =>
      createPlaqueLabelTexture(item),
    )

    const printMatsByItem = itemPrintTextures.map(
      (tex) => new THREE.MeshBasicMaterial({ map: tex }),
    )
    const labelMatsByItem = itemLabelTextures.map(
      (tex) => new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
    )

    this.dynamicTextures.push(...itemPrintTextures, ...itemLabelTextures)
    this.dynamicMaterials.push(...printMatsByItem, ...labelMatsByItem)

    const outerGlowGeom = this.sharedGeometries[4] as THREE.PlaneGeometry
    const innerGlowGeom = this.sharedGeometries[5] as THREE.PlaneGeometry
    const shadowGeom = this.sharedGeometries[6] as THREE.PlaneGeometry
    const frameGeom = this.sharedGeometries[7] as THREE.BoxGeometry
    const printGeom = this.sharedGeometries[8] as THREE.PlaneGeometry
    const labelGeom = this.sharedGeometries[9] as THREE.PlaneGeometry

    const glowMatFull = this.sharedMaterials[4] as THREE.MeshBasicMaterial
    const glowMatSoft = this.sharedMaterials[5] as THREE.MeshBasicMaterial
    const shadowMat = this.sharedMaterials[6] as THREE.MeshBasicMaterial
    const frameMat = this.sharedMaterials[7] as THREE.MeshBasicMaterial

    const slots = buildWallSlots(items.length)
    const handles: SlotHandle[] = []
    const raycastableMeshes: THREE.Mesh[] = []

    for (const meta of slots) {
      const hasPhoto = meta.itemIndex !== null
      const group = new THREE.Group()
      const px = meta.radius * Math.cos(meta.angle)
      const pz = meta.radius * Math.sin(meta.angle)
      group.position.set(px, 0, pz)
      if (meta.wall === 'outer') {
        group.lookAt(0, 0, 0)
      } else {
        group.lookAt(px * 2, 0, pz * 2)
      }

      // 1. Curved top-down picture-light glow (softer on blank white frames)
      const glowMesh = new THREE.Mesh(
        meta.wall === 'outer' ? outerGlowGeom : innerGlowGeom,
        hasPhoto ? glowMatFull : glowMatSoft,
      )
      glowMesh.position.set(0, PRINT_Y + 0.276 * PRINT_H, 0.005)
      group.add(glowMesh)

      // 2. Contact shadow
      const shadowMesh = new THREE.Mesh(shadowGeom, shadowMat)
      shadowMesh.position.set(0.05, PRINT_Y - 0.06, 0.01)
      group.add(shadowMesh)

      // 3. Brass frame box
      const frameMesh = new THREE.Mesh(frameGeom, frameMat)
      frameMesh.position.set(0, PRINT_Y, 0.045)
      group.add(frameMesh)

      // 4. Print plane (populated photo or pure blank white canvas)
      const printMesh = new THREE.Mesh(
        printGeom,
        hasPhoto ? printMatsByItem[meta.itemIndex!] : blankMat,
      )
      printMesh.position.set(0, PRINT_Y, 0.077)
      printMesh.userData = { slotIndex: meta.slotIndex }
      group.add(printMesh)

      if (hasPhoto) {
        // 5. Centered plaque label plane directly beneath populated frames
        const labelMesh = new THREE.Mesh(labelGeom, labelMatsByItem[meta.itemIndex!])
        labelMesh.position.set(0, PRINT_Y - PRINT_H / 2 - 0.42, 0.02)
        group.add(labelMesh)
        raycastableMeshes.push(printMesh)
      }

      this.printsRoot.add(group)
      handles.push({ meta, group, printMesh })
    }

    this.slotHandles = handles
    this.printMeshes = raycastableMeshes
    this.updateAwayState()
    this.signalReady()
  }

  private clearSlots(): void {
    while (this.printsRoot.children.length > 0) {
      this.printsRoot.remove(this.printsRoot.children[0])
    }
    for (const m of this.dynamicMaterials) m.dispose()
    this.dynamicMaterials.length = 0
    for (const t of this.dynamicTextures) t.dispose()
    this.dynamicTextures.length = 0
    this.slotHandles = []
    this.printMeshes = []
    this.hoveredPrintMesh = null
    if (this.focusedSlot) {
      this.focusedSlot = null
      this.callbacks.onFocusChange(null)
    }
    this.emitPill(false, 0, 0)
  }

  public startIntro(): void {
    if (this.introDone || this.disposed) return
    this.introDone = true
    if (this.isReducedMotion()) {
      this.introStartTime = null
      this.currentPose = getWalkPose(this.targetTh, this.isSmallPortrait())
      this.applyCameraPose(this.currentPose)
      return
    }
    this.introStartTime = performance.now()
  }

  private signalReady(): void {
    if (this.readySignaled) return
    this.readySignaled = true
    this.callbacks.onAssetsReady()
  }

  public setPaused(paused: boolean): void {
    this.paused = paused
    if (paused) {
      this.emitPill(false, 0, 0)
    } else {
      this.lastFrameTime = performance.now()
      this.updateCursor('grab')
    }
  }

  public step(direction: 1 | -1): void {
    if (this.disposed) return
    if (this.focusedSlot && this.focusedSlot.itemIndex !== null) {
      const slots = this.slotHandles.map((h) => h.meta)
      const nextSlot = getAdjacentPopulatedSlot(slots, this.focusedSlot.itemIndex, direction)
      if (nextSlot) {
        this.focusSlot(nextSlot.slotIndex)
        return
      }
    }
    this.introStartTime = null
    this.targetTh = stepSlotTarget(this.targetTh, direction, this.currentOffset())
  }

  public returnToStart(): void {
    if (this.disposed) return
    this.introStartTime = null
    const d = this.currentOffset()
    if (this.focusedSlot) {
      this.focusedSlot = null
      this.callbacks.onFocusChange(null)
      this.emitPill(false, 0, 0)
    }
    const target = shortestAngleNear(d, this.currentPose.th)
    const toPose = getWalkPose(target, this.isSmallPortrait())

    if (this.isReducedMotion()) {
      this.glide = null
      this.walkTh = target
      this.targetTh = target
      this.currentPose = toPose
      this.applyCameraPose(this.currentPose)
      this.updateAwayState()
      return
    }

    this.walkTh = target
    this.targetTh = target
    this.glide = {
      from: { ...this.currentPose },
      to: toPose,
      startTime: performance.now(),
      duration: FOCUS_GLIDE_DURATION * 1000,
      mode: 'unfocus',
      targetSlot: null,
    }
  }

  public stepBack(): void {
    if (!this.focusedSlot && !this.glide) return
    const now = performance.now()
    const d = this.currentOffset()
    const walkTargetTh = this.currentPose.th + d
    this.walkTh = walkTargetTh
    this.targetTh = walkTargetTh
    const toPose = getWalkPose(walkTargetTh, this.isSmallPortrait())
    this.focusedSlot = null
    this.callbacks.onFocusChange(null)
    this.emitPill(false, 0, 0)

    if (this.isReducedMotion()) {
      this.glide = null
      this.currentPose = toPose
      this.applyCameraPose(this.currentPose)
      return
    }

    this.glide = {
      from: { ...this.currentPose },
      to: toPose,
      startTime: now,
      duration: FOCUS_GLIDE_DURATION * 1000,
      mode: 'unfocus',
      targetSlot: null,
    }
  }

  public focusSlot(slotIndex: number): void {
    const handle = this.slotHandles[slotIndex]
    if (!handle || handle.meta.itemIndex === null) return
    const { meta } = handle
    this.introStartTime = null

    const wrappedAngle = shortestAngleNear(meta.angle, this.currentPose.th)
    const toPose = getFocusPose(wrappedAngle, meta.wall, this.isSmallPortrait())
    this.focusedSlot = meta
    this.callbacks.onFocusChange(meta)

    if (this.isReducedMotion()) {
      this.glide = null
      this.currentPose = toPose
      this.walkTh = wrappedAngle
      this.targetTh = wrappedAngle
      this.applyCameraPose(this.currentPose)
      this.updateAwayState()
      return
    }

    this.glide = {
      from: { ...this.currentPose },
      to: toPose,
      startTime: performance.now(),
      duration: FOCUS_GLIDE_DURATION * 1000,
      mode: 'focus',
      targetSlot: meta,
    }
  }

  public focusItem(itemIndex: number): void {
    const slots = this.slotHandles.map((h) => h.meta)
    const targetSlot = findSlotForItem(slots, itemIndex)
    if (!targetSlot) return
    this.focusSlot(targetSlot.slotIndex)
  }

  public getSlotScreenRect(slotIndex: number): DOMRect | null {
    const handle = this.slotHandles[slotIndex]
    if (!handle) return null
    return this.projectMeshScreenRect(handle.printMesh)
  }

  public getFocusedSlot(): SlotMeta | null {
    return this.focusedSlot
  }

  private projectMeshScreenRect(mesh: THREE.Mesh): DOMRect {
    this.camera.updateMatrixWorld()
    mesh.updateMatrixWorld()
    const halfW = PRINT_W / 2
    const halfH = PRINT_H / 2
    const corners = [
      new THREE.Vector3(-halfW, -halfH, 0),
      new THREE.Vector3(halfW, -halfH, 0),
      new THREE.Vector3(halfW, halfH, 0),
      new THREE.Vector3(-halfW, halfH, 0),
    ]
    const canvasRect = this.renderer.domElement.getBoundingClientRect()
    let minX = Number.POSITIVE_INFINITY
    let minY = Number.POSITIVE_INFINITY
    let maxX = Number.NEGATIVE_INFINITY
    let maxY = Number.NEGATIVE_INFINITY

    for (const corner of corners) {
      corner.applyMatrix4(mesh.matrixWorld)
      corner.project(this.camera)
      const sx = canvasRect.left + ((corner.x + 1) / 2) * canvasRect.width
      const sy = canvasRect.top + ((-corner.y + 1) / 2) * canvasRect.height
      if (sx < minX) minX = sx
      if (sy < minY) minY = sy
      if (sx > maxX) maxX = sx
      if (sy > maxY) maxY = sy
    }

    return new DOMRect(minX, minY, Math.max(1, maxX - minX), Math.max(1, maxY - minY))
  }

  private applyCameraPose(pose: CameraPose): void {
    const { position, target } = cameraPositionAndTarget(pose)
    this.camera.position.set(position[0], position[1], position[2])
    this.camera.lookAt(target[0], target[1], target[2])
  }

  private updateAwayState(): void {
    if (!this.callbacks.onAwayFromPhotosChange || this.slotHandles.length === 0) return
    const slots = this.slotHandles.map((h) => h.meta)
    const away = !this.focusedSlot && !isNearPopulatedSlots(slots, this.currentPose.th)
    if (away !== this.lastAwayState) {
      this.lastAwayState = away
      this.callbacks.onAwayFromPhotosChange(away)
    }
  }

  private applyResize = (): void => {
    if (this.disposed) return
    const { width, height } = this.getViewportSize()
    this.camera.fov = width >= height ? 56 : 70
    this.camera.aspect = width / Math.max(1, height)
    this.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setSize(width, height, false)

    if (!this.focusedSlot && !this.glide) {
      this.currentPose = getWalkPose(this.walkTh, this.isSmallPortrait())
      this.applyCameraPose(this.currentPose)
    }
  }

  private updateCursor(cursor: 'grab' | 'grabbing' | 'pointer'): void {
    if (this.lastCursor === cursor) return
    this.lastCursor = cursor
    this.callbacks.onCursorChange?.(cursor)
  }

  private emitPill(visible: boolean, x: number, y: number): void {
    const rx = Math.round(x)
    const ry = Math.round(y)
    const key = visible ? `1:${rx}:${ry}` : '0'
    if (key === this.lastPillKey) return
    this.lastPillKey = key
    this.callbacks.onPillChange({ visible, x: rx, y: ry })
  }

  private raycastPrint(clientX: number, clientY: number): THREE.Mesh | null {
    if (this.printMeshes.length === 0) return null
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1
    this.pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
    this.raycaster.setFromCamera(this.pointerNdc, this.camera)
    const hits = this.raycaster.intersectObjects(this.printMeshes, false)
    if (hits.length === 0) return null
    return hits[0].object as THREE.Mesh
  }

  private onWheel = (e: WheelEvent): void => {
    if (this.paused || this.disposed) return
    e.preventDefault()
    if (this.focusedSlot) {
      this.stepBack()
    }
    this.introStartTime = null
    const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY
    const delta = -dy * 0.0016
    this.targetTh += delta
    if (this.glide && this.glide.mode === 'unfocus') {
      this.glide.to.th += delta
    }
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.paused || this.disposed || e.button !== 0) return
    this.isPointerDown = true
    this.isDragging = false
    this.dragStartX = e.clientX
    this.dragStartY = e.clientY
    this.dragStartTarget = this.focusedSlot ? this.currentPose.th : this.targetTh
    this.lastPointerClientX = e.clientX
    this.lastPointerClientY = e.clientY
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId)
    } catch {
      // Ignore synthetic events without capture
    }
  }

  private onPointerMove = (e: PointerEvent): void => {
    if (this.paused || this.disposed) return
    this.lastPointerClientX = e.clientX
    this.lastPointerClientY = e.clientY

    if (this.isPointerDown) {
      const dx = e.clientX - this.dragStartX
      const dy = e.clientY - this.dragStartY
      if (!this.isDragging && Math.hypot(dx, dy) > 6) {
        this.isDragging = true
        if (this.focusedSlot) {
          this.stepBack()
          this.dragStartTarget = this.targetTh
        }
        this.introStartTime = null
        this.updateCursor('grabbing')
      }
      if (this.isDragging) {
        const delta = Math.abs(dx) > Math.abs(dy) ? dx : dy
        const sens = this.isSmallScreen() ? 0.0042 : 0.0022
        const nextTh = this.dragStartTarget + delta * sens
        this.targetTh = nextTh
        if (this.glide && this.glide.mode === 'unfocus') {
          this.glide.to.th = nextTh
        }
        this.emitPill(false, 0, 0)
        return
      }
    }

    const hit = this.raycastPrint(e.clientX, e.clientY)
    this.hoveredPrintMesh = hit
    this.updateCursor(hit ? 'pointer' : 'grab')

    if (!this.isSmallScreen()) {
      const isFocusedHit =
        hit !== null &&
        this.focusedSlot !== null &&
        hit.userData.slotIndex === this.focusedSlot.slotIndex
      if (isFocusedHit) {
        this.emitPill(true, e.clientX, e.clientY)
      } else {
        this.emitPill(false, 0, 0)
      }
    }
  }

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.isPointerDown) return
    const wasDragging = this.isDragging
    this.isPointerDown = false
    this.isDragging = false
    try {
      this.renderer.domElement.releasePointerCapture(e.pointerId)
    } catch {
      // Ignore
    }

    if (wasDragging) {
      this.updateCursor(this.hoveredPrintMesh ? 'pointer' : 'grab')
      return
    }

    if (this.paused || this.disposed) return
    const hit = this.raycastPrint(e.clientX, e.clientY)

    if (!hit) {
      if (this.focusedSlot) {
        this.stepBack()
      }
      return
    }

    const slotIndex = hit.userData.slotIndex as number
    const handle = this.slotHandles[slotIndex]
    if (!handle || handle.meta.itemIndex === null) return

    if (this.focusedSlot && this.focusedSlot.slotIndex === slotIndex) {
      const rect = this.projectMeshScreenRect(handle.printMesh)
      this.emitPill(false, 0, 0)
      this.callbacks.onOpenFocused(handle.meta.itemIndex, rect)
      return
    }

    this.focusSlot(slotIndex)
  }

  private onPointerLeave = (): void => {
    this.hoveredPrintMesh = null
    if (!this.isSmallScreen()) {
      this.emitPill(false, 0, 0)
    }
    if (!this.isPointerDown) this.updateCursor('grab')
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement
    dom.addEventListener('wheel', this.onWheel, { passive: false })
    dom.addEventListener('pointerdown', this.onPointerDown)
    dom.addEventListener('pointermove', this.onPointerMove)
    dom.addEventListener('pointerup', this.onPointerUp)
    dom.addEventListener('pointercancel', this.onPointerUp)
    dom.addEventListener('pointerleave', this.onPointerLeave)
    window.addEventListener('resize', this.applyResize)
    this.smallScreenMql.addEventListener('change', this.applyResize)
  }

  private unbindEvents(): void {
    const dom = this.renderer.domElement
    dom.removeEventListener('wheel', this.onWheel)
    dom.removeEventListener('pointerdown', this.onPointerDown)
    dom.removeEventListener('pointermove', this.onPointerMove)
    dom.removeEventListener('pointerup', this.onPointerUp)
    dom.removeEventListener('pointercancel', this.onPointerUp)
    dom.removeEventListener('pointerleave', this.onPointerLeave)
    window.removeEventListener('resize', this.applyResize)
    this.smallScreenMql.removeEventListener('change', this.applyResize)
  }

  private startLoop(): void {
    this.lastFrameTime = performance.now()
    const tick = (now: number) => {
      if (this.disposed) return
      this.rafId = requestAnimationFrame(tick)
      if (this.paused) return

      const dt = Math.min(0.1, Math.max(0.001, (now - this.lastFrameTime) / 1000))
      this.lastFrameTime = now

      if (this.glide) {
        const rawT = (now - this.glide.startTime) / this.glide.duration
        this.currentPose = interpolateFocusPose(this.glide.from, this.glide.to, rawT)
        if (rawT >= 1) {
          this.currentPose = this.glide.to
          if (this.glide.mode === 'unfocus') {
            this.walkTh = this.currentPose.th
            this.targetTh = this.currentPose.th
          }
          this.glide = null
        }
      } else if (this.introStartTime !== null) {
        const rawT = (now - this.introStartTime) / (INTRO_CAMERA_DURATION * 1000)
        const e = easeOutExpo(rawT)
        const base = getWalkPose(this.targetTh, this.isSmallPortrait())
        this.currentPose = {
          th: base.th + 0.16 * (1 - e),
          r: base.r - 0.35 * (1 - e),
          yaw: base.yaw,
          y: base.y,
          pitch: base.pitch,
        }
        this.walkTh = this.currentPose.th
        if (rawT >= 1) {
          this.introStartTime = null
          this.walkTh = this.targetTh
          this.currentPose = base
        }
      } else if (!this.focusedSlot) {
        if (this.isReducedMotion()) {
          this.walkTh = this.targetTh
        } else {
          this.walkTh = stepExponentialFollow(this.walkTh, this.targetTh, dt, WALK_TAU)
        }
        this.currentPose = getWalkPose(this.walkTh, this.isSmallPortrait())
      }

      this.applyCameraPose(this.currentPose)
      this.renderer.render(this.scene, this.camera)
      this.updateAwayState()

      if (this.focusedSlot && this.isSmallScreen()) {
        const rect = this.getSlotScreenRect(this.focusedSlot.slotIndex)
        if (rect) {
          this.emitPill(true, rect.left + rect.width / 2, rect.top + rect.height * 0.55)
        }
      } else if (
        this.focusedSlot &&
        !this.isSmallScreen() &&
        this.hoveredPrintMesh &&
        this.hoveredPrintMesh.userData.slotIndex === this.focusedSlot.slotIndex &&
        !this.isDragging
      ) {
        this.emitPill(true, this.lastPointerClientX, this.lastPointerClientY)
      }
    }
    this.rafId = requestAnimationFrame(tick)
  }

  public dispose(): void {
    this.disposed = true
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    this.unbindEvents()
    this.clearSlots()
    for (const g of this.sharedGeometries) g.dispose()
    for (const m of this.sharedMaterials) m.dispose()
    for (const t of this.sharedTextures) t.dispose()
    this.sharedGeometries.length = 0
    this.sharedMaterials.length = 0
    this.sharedTextures.length = 0
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
