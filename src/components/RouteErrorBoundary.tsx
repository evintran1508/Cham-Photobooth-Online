import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
}

export class RouteErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error is rendered to the user via the fallback UI below.
  }

  render() {
    if (this.state.hasError) {
      return (
        <section className="silver-panel mx-auto my-8 max-w-lg space-y-4 rounded-2xl p-6 text-center">
          <h1 className="font-display text-xl font-bold text-[#2B1810]">
            Đã có sự cố khi tải trang
          </h1>
          <p className="text-sm leading-relaxed text-[#63483B]">
            Có thể mạng vừa gián đoạn hoặc ứng dụng vừa được cập nhật phiên bản mới. Hãy tải lại
            trang để tiếp tục.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-full bg-[#FFC83D] px-6 py-2.5 text-sm font-bold text-[#3B2218] transition hover:bg-[#FFB703]"
          >
            Tải lại trang
          </button>
        </section>
      )
    }

    return this.props.children
  }
}
