import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <section className="silver-panel mx-auto my-8 max-w-lg space-y-4 rounded-2xl p-6 text-center">
      <h1 className="font-display text-xl font-bold text-[#2B1810]">Không tìm thấy trang</h1>
      <p className="text-sm leading-relaxed text-[#63483B]">
        Đường dẫn này không đúng hoặc trang không còn nữa. Hãy kiểm tra lại link hoặc quay về trang
        chủ.
      </p>
      <Link
        to="/"
        className="inline-block rounded-full bg-[#FFC83D] px-6 py-2.5 text-sm font-bold text-[#3B2218] transition hover:bg-[#FFB703]"
      >
        Về trang chủ
      </Link>
    </section>
  )
}
