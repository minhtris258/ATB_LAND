import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/layout/Header';
import Footer from '../components/layout/Footer';

const LEGAL_SECTIONS = [
  {
    id: 'quy-che-hoat-dong',
    badge: 'Điều 1',
    title: 'Quy chế hoạt động sàn giao dịch ATB LAND',
    updatedAt: '01/12/2026',
    summary:
      'Quy định về nguyên tắc vận hành, quyền và nghĩa vụ của người tìm chỗ ở, chủ trọ/cơ sở lưu trú và ban quản trị nền tảng ATB LAND.',
    items: [
      {
        heading: '1.1. Nguyên tắc minh bạch thông tin',
        content:
          'Mọi tin đăng phòng trọ, căn hộ dịch vụ, nhà nghỉ, khách sạn và resort trên ATB LAND phải cung cấp đúng địa chỉ, giá thuê niêm yết, chi phí điện nước/dịch vụ đi kèm và hình ảnh thực tế của cơ sở.',
      },
      {
        heading: '1.2. Cam kết không thu cọc giữ chỗ trực tuyến',
        content:
          'ATB LAND đóng vai trò nền tảng kết nối và đặt lịch hẹn trực tiếp. Nền tảng không thu tiền đặt cọc giữ phòng trực tuyến; mọi giao dịch đặt cọc, ký hợp đồng thuê dài hạn hoặc thanh toán lưu trú được thực hiện trực tiếp giữa khách hàng và chủ cơ sở sau khi xác nhận thực tế.',
      },
      {
        heading: '1.3. Trách nhiệm của Chủ trọ & Cơ sở lưu trú',
        content:
          'Đảm bảo cơ sở lưu trú đáp ứng đầy đủ điều kiện về an ninh trật tự, phòng cháy chữa cháy, đăng ký tạm trú/lưu trú theo quy định pháp luật hiện hành và cập nhật kịp thời tình trạng phòng trống.',
      },
    ],
  },
  {
    id: 'bao-ve-du-lieu',
    badge: 'Điều 2',
    title: 'Chính sách bảo vệ dữ liệu cá nhân',
    updatedAt: '01/12/2026',
    summary:
      'Tuân thủ quy định về bảo vệ dữ liệu cá nhân tại Việt Nam, cam kết chỉ thu thập và sử dụng thông tin phục vụ đúng mục đích kết nối đặt phòng.',
    items: [
      {
        heading: '2.1. Phạm vi thông tin thu thập',
        content:
          'ATB LAND chỉ thu thập các thông tin cần thiết gồm: họ tên, số điện thoại, email liên hệ, thời gian hẹn xem phòng hoặc lưu trú để chuyển tiếp tới đúng chủ cơ sở mà người dùng lựa chọn.',
      },
      {
        heading: '2.2. Lưu trữ và bảo mật dữ liệu',
        content:
          'Dữ liệu người dùng được mã hóa trong quá trình truyền tải, phân quyền truy cập chặt chẽ và tuyệt đối không mua bán, chia sẻ cho bên thứ ba phục vụ mục đích quảng cáo trái phép.',
      },
      {
        heading: '2.3. Quyền của chủ thể dữ liệu',
        content:
          'Người dùng có quyền xem lại, chỉnh sửa thông tin cá nhân, hủy lịch hẹn hoặc yêu cầu xóa dữ liệu tài khoản khỏi hệ thống bất cứ lúc nào thông qua kênh hỗ trợ chính thức.',
      },
    ],
  },
  {
    id: 'dieu-khoan-dat-lich',
    badge: 'Điều 3',
    title: 'Điều khoản đặt lịch xem phòng & giữ phòng',
    updatedAt: '01/12/2026',
    summary:
      'Quy định quy trình xác nhận lịch hẹn xem phòng trọ/căn hộ và giữ phòng nhà nghỉ/khách sạn qua hệ thống ATB LAND.',
    items: [
      {
        heading: '3.1. Đối với lịch hẹn xem phòng trọ & căn hộ',
        content:
          'Khách thuê đặt lịch hẹn miễn phí trên hệ thống. Chủ trọ có trách nhiệm phản hồi xác nhận khung giờ trong vòng 2 giờ làm việc và đón tiếp đúng thông tin phòng đã đăng.',
      },
      {
        heading: '3.2. Đối với yêu cầu giữ phòng nhà nghỉ, khách sạn & resort',
        content:
          'Yêu cầu giữ phòng có hiệu lực theo khung giờ nhận phòng đã đăng ký. Trường hợp thay đổi kế hoạch hoặc đến muộn, khách hàng vui lòng thông báo trước cho cơ sở lưu trú để duy trì trạng thái giữ phòng.',
      },
      {
        heading: '3.3. Nghiêm cấm hành vi lợi dụng nền tảng',
        content:
          'Nghiêm cấm các hành vi đặt lịch ảo, đăng tin sai sự thật, dẫn dụ khách sang địa điểm khác kém chất lượng hoặc thu các khoản phí ngoài thỏa thuận ban đầu.',
      },
    ],
  },
  {
    id: 'giai-quyet-khieu-nai',
    badge: 'Điều 4',
    title: 'Cơ chế tiếp nhận & giải quyết khiếu nại',
    updatedAt: '01/12/2026',
    summary:
      'Quy trình xử lý phản ánh khi tin đăng sai lệch, chủ cơ sở không thực hiện đúng cam kết hoặc phát sinh tranh chấp trong quá trình kết nối.',
    items: [
      {
        heading: '4.1. Kênh tiếp nhận phản ánh',
        content:
          'Người dùng gửi phản ánh qua biểu mẫu trực tuyến trên trang này, email hotro@atbland.vn hoặc hotline 1900 6868 (08:00 – 21:00 hàng ngày) kèm mã tin đăng hoặc thông tin lịch hẹn.',
      },
      {
        heading: '4.2. Thời hạn xác minh & xử lý',
        content:
          'ATB LAND tiếp nhận và phản hồi trong vòng 24 giờ làm việc. Nếu xác minh tin đăng sai giá, sai địa chỉ hoặc có dấu hiệu gian lận, hệ thống sẽ gỡ bỏ tin đăng ngay lập tức và khóa tài khoản vi phạm.',
      },
    ],
  },
];

export default function LegalPage() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState(LEGAL_SECTIONS[0].id);
  const [reportForm, setReportForm] = useState({
    fullName: '',
    contact: '',
    topic: 'TIN_DANG_SAI',
    content: '',
  });
  const [toastMsg, setToastMsg] = useState('');

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3200);
  };

  const handleSelectSection = (id) => {
    setActiveTab(id);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleReportSubmit = (e) => {
    e.preventDefault();
    if (!reportForm.fullName.trim() || !reportForm.contact.trim() || !reportForm.content.trim()) {
      showToast('Vui lòng điền đầy đủ họ tên, thông tin liên hệ và nội dung phản ánh.');
      return;
    }
    showToast('Đã tiếp nhận phản ánh của bạn! Bộ phận Pháp chế & Hỗ trợ sẽ phản hồi trong 24h.');
    setReportForm({
      fullName: '',
      contact: '',
      topic: 'TIN_DANG_SAI',
      content: '',
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 antialiased">
      {/* Toast thông báo */}
      {toastMsg && (
        <div className="fixed top-5 right-4 z-50 max-w-sm w-full px-4 py-3 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold shadow-lg">
          {toastMsg}
        </div>
      )}

      {/* Banner đầu trang Quy chế & Pháp lý */}
      <section className="bg-gradient-to-br from-slate-900 via-teal-900 to-teal-700 py-12 sm:py-16 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl justify-self-center">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold border border-white/20 mb-3">
              Minh bạch giao dịch • Bảo vệ quyền lợi người thuê &amp; chủ cơ sở
            </span>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
              Quy Chế Hoạt Động &amp; Chính Sách Pháp Lý ATB LAND
            </h1>
            <p className="mt-3 text-sm sm:text-base text-teal-100 leading-relaxed">
              Tổng hợp đầy đủ quy chế vận hành sàn kết nối chỗ ở, chính sách bảo vệ dữ liệu cá nhân, điều khoản đặt lịch và quy trình tiếp nhận giải quyết khiếu nại.
            </p>
          </div>
        </div>
      </section>

      {/* Nội dung chính: Mục lục bên trái + Văn bản chi tiết bên phải */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Cột mục lục điều hướng nhanh */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-3">
                Danh mục quy chế &amp; điều khoản
              </h2>
              <nav className="space-y-1.5">
                {LEGAL_SECTIONS.map((sec) => {
                  const isActive = activeTab === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => handleSelectSection(sec.id)}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-between gap-2 ${
                        isActive
                          ? 'bg-teal-50 text-teal-700 border border-teal-200'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{sec.title}</span>
                      <span className="shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-600">
                        {sec.badge}
                      </span>
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Thẻ cam kết nhanh */}
            <div className="bg-slate-900 text-white rounded-2xl p-5 space-y-2.5">
              <span className="inline-block px-2.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-xs font-bold">
                Nguyên tắc cốt lõi
              </span>
              <h3 className="text-base font-extrabold">0đ Thu cọc trực tuyến</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                ATB LAND không yêu cầu chuyển khoản đặt cọc qua website hay trung gian. Chỉ giao dịch trực tiếp sau khi đã xem phòng hoặc xác nhận tại quầy lễ tân.
              </p>
            </div>
          </aside>

          {/* Cột nội dung chi tiết */}
          <div className="lg:col-span-8 space-y-8">
            {LEGAL_SECTIONS.map((sec) => (
              <section
                key={sec.id}
                id={sec.id}
                className="scroll-mt-24 bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-5"
              >
                <div className="border-b border-slate-100 pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <span className="px-2.5 py-0.5 rounded-lg bg-teal-100 text-teal-700 text-xs font-bold">
                      {sec.badge}
                    </span>
                    <span className="text-xs text-slate-400">
                      Cập nhật lần cuối: {sec.updatedAt}
                    </span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                    {sec.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">
                    {sec.summary}
                  </p>
                </div>

                <div className="space-y-4">
                  {sec.items.map((item) => (
                    <div
                      key={item.heading}
                      className="p-4 rounded-2xl bg-slate-50/80 border border-slate-100"
                    >
                      <h3 className="text-sm sm:text-base font-bold text-slate-900">
                        {item.heading}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                        {item.content}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            ))}

            {/* Biểu mẫu gửi phản ánh / khiếu nại trực tuyến */}
            <section
              id="gui-khieu-nai"
              className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs"
            >
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                Gửi phản ánh tin đăng hoặc yêu cầu hỗ trợ pháp lý
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1 mb-5">
                Phát hiện tin đăng sai giá, yêu cầu chuyển khoản cọc trước hoặc thông tin không chính xác? Hãy báo ngay cho chúng tôi.
              </p>

              <form onSubmit={handleReportSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                      Họ và tên *
                    </label>
                    <input
                      type="text"
                      placeholder="Nhập họ tên của bạn"
                      value={reportForm.fullName}
                      onChange={(e) =>
                        setReportForm((prev) => ({ ...prev, fullName: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-600 px-3.5 py-2.5 text-sm outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                      Email hoặc Số điện thoại *
                    </label>
                    <input
                      type="text"
                      placeholder="Để chúng tôi phản hồi kết quả"
                      value={reportForm.contact}
                      onChange={(e) =>
                        setReportForm((prev) => ({ ...prev, contact: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-600 px-3.5 py-2.5 text-sm outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    Nhóm vấn đề cần hỗ trợ
                  </label>
                  <select
                    value={reportForm.topic}
                    onChange={(e) =>
                      setReportForm((prev) => ({ ...prev, topic: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-600 px-3.5 py-2.5 text-sm outline-none"
                  >
                    <option value="TIN_DANG_SAI">Báo cáo tin đăng sai giá / sai ảnh thực tế</option>
                    <option value="YEU_CAU_COC">Chủ cơ sở yêu cầu chuyển khoản cọc trước</option>
                    <option value="DU_LIEU_CA_NHAN">Yêu cầu chỉnh sửa / xóa dữ liệu cá nhân</option>
                    <option value="KHAC">Góp ý &amp; Khiếu nại khác</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    Nội dung chi tiết *
                  </label>
                  <textarea
                    rows={4}
                    placeholder="Mô tả chi tiết tên phòng/cơ sở lưu trú, thời gian xảy ra sự việc..."
                    value={reportForm.content}
                    onChange={(e) =>
                      setReportForm((prev) => ({ ...prev, content: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-600 px-3.5 py-2.5 text-sm outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm shadow-sm transition"
                >
                  Gửi phản ánh tới ATB LAND
                </button>
              </form>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}