import { useState } from 'react';
import { ChevronDown, HelpCircle } from 'lucide-react';

const INTRO_PARAGRAPHS = [
  <>
    Tìm phòng trọ, nhà trọ trên{' '}
    <span className="font-semibold text-teal-600">ATB LAND</span> là lựa chọn phù hợp cho những ai
    muốn tiết kiệm thời gian và nhanh chóng tiếp cận nguồn phòng mới. Điểm mạnh nổi bật của ATB LAND
    nằm ở{' '}
    <strong className="font-bold text-slate-900">
      trải nghiệm tìm kiếm trực tuyến trực quan trên mọi thiết bị
    </strong>
    , giúp người dùng dễ dàng tìm kiếm phòng trọ ngay trên điện thoại hoặc máy tính và chủ động cập
    nhật thông tin mọi lúc.
  </>,
  <>
    Thay vì phải liên tục tìm kiếm trên nhiều hội nhóm hoặc website khác nhau, người thuê có thể
    theo dõi các tin phòng mới, mức giá, diện tích, vị trí và hình ảnh được cập nhật trên nền tảng.
    Đặc biệt, hệ thống vận hành tập trung giúp ATB LAND có lợi thế trong việc{' '}
    <strong className="font-bold text-slate-900">cập nhật thông tin phòng trọ nhanh chóng</strong>,
    hỗ trợ người dùng tiếp cận những lựa chọn mới sớm hơn.
  </>,
  'Các bộ lọc theo khu vực, giá thuê, loại hình phòng ở cũng giúp quá trình tìm kiếm thuận tiện và chính xác hơn. Dù đang tìm phòng trọ giá rẻ, phòng gần trường học, nơi làm việc hay nhà trọ tại các tỉnh thành khác nhau, người dùng đều có thể sử dụng ATB LAND như một kênh tìm kiếm tập trung, tiện lợi và dễ sử dụng.',
  <>
    Với lợi thế về{' '}
    <span className="font-semibold text-teal-600">
      bản đồ khu vực, đặt lịch hẹn xem phòng và thông tin minh bạch
    </span>
    , ATB LAND hướng đến việc mang đến trải nghiệm tìm trọ nhanh, thuận tiện và cập nhật hơn cho
    người thuê.
  </>,
];

const CUSTOMER_FAQS = [
  {
    q: '1. ATB LAND là gì?',
    a: 'ATB LAND là nền tảng cung cấp thông tin về phòng trọ, nhà cho thuê, căn hộ, khách sạn và homestay, giúp người có nhu cầu thuê dễ dàng tìm kiếm và kết nối với người cho thuê.',
  },
  {
    q: '2. Có thể tìm phòng trọ ở những tỉnh, thành nào trên ATB LAND?',
    a: 'ATB LAND cung cấp thông tin phòng trọ tại nhiều tỉnh, thành trên cả nước. Người dùng có thể lựa chọn khu vực cụ thể để tìm kiếm những tin phù hợp với nhu cầu.',
  },
  {
    q: '3. ATB LAND có những loại hình chỗ ở nào?',
    a: 'Bạn có thể tìm phòng trọ, nhà nguyên căn, căn hộ cho thuê, khách sạn và homestay trên hệ thống ATB LAND.',
  },
  {
    q: '4. Có thể tìm phòng theo quận, huyện hoặc vị trí không?',
    a: 'Có. ATB LAND hỗ trợ tìm kiếm theo tỉnh/thành, quận/huyện và vị trí, giúp người thuê thu hẹp phạm vi tìm kiếm và dễ dàng tìm phòng gần trường học, nơi làm việc hoặc khu vực mong muốn.',
  },
  {
    q: '5. Có thể tìm phòng trên ATB LAND theo mức giá không?',
    a: 'Có. Khi tìm phòng, bạn có thể tham khảo thông tin giá thuê được chủ trọ cung cấp trong từng tin đăng để lựa chọn những phòng phù hợp với ngân sách.',
  },
  {
    q: '6. Thông tin phòng trọ trên ATB LAND có được cập nhật thường xuyên không?',
    a: 'ATB LAND xây dựng hệ thống để người cho thuê đăng và cập nhật thông tin phòng. Người tìm phòng nên ưu tiên những tin mới và xác nhận lại tình trạng phòng trực tiếp với chủ trọ trước khi thuê.',
  },
  {
    q: '7. Có cần đăng ký tài khoản để tìm phòng trọ không?',
    a: 'Theo quy chế của ATB LAND, người thuê đăng ký tài khoản để tìm hiểu thông tin phòng trọ, nhà cho thuê và chỗ ở ghép.',
  },
  {
    q: '8. Có nên đi xem phòng trước khi quyết định thuê không?',
    a: 'Có. ATB LAND khuyến nghị người thuê tìm hiểu kỹ thông tin, liên hệ với người cho thuê và đến xem phòng trực tiếp trước khi đưa ra quyết định thuê.',
  },
  {
    q: '9. ATB LAND có trực tiếp cho thuê phòng không?',
    a: 'Không. ATB LAND là nền tảng cung cấp thông tin và kết nối người tìm trọ với người cho thuê. Việc thuê phòng, giá thuê, tiền cọc và hợp đồng sẽ do người thuê và người cho thuê trực tiếp thỏa thuận.',
  },
];

function FaqItem({ item, isOpen, onToggle }) {
  return (
    <div
      className={`overflow-hidden rounded-2xl border transition ${
        isOpen
          ? 'border-teal-500/50 bg-teal-50/30 shadow-2xs'
          : 'border-slate-200 bg-white hover:border-teal-300'
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
      >
        <span className="text-sm font-bold text-slate-900 sm:text-base">{item.q}</span>
        <ChevronDown
          size={18}
          className={`shrink-0 text-teal-600 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div className="border-t border-slate-100 bg-white px-5 py-3.5 text-sm leading-relaxed text-zinc-700">
          {item.a}
        </div>
      )}
    </div>
  );
}

export default function CustomerFaqSection() {
  const [openIndex, setOpenIndex] = useState(0);
  const [isIntroExpanded, setIsIntroExpanded] = useState(false);

  return (
    <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xs sm:p-8 lg:p-10">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Cột trái: Giới thiệu */}
          <div className="space-y-4 lg:col-span-4 lg:sticky lg:top-24 lg:self-start">
            <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
              Vì sao nên tìm phòng trọ, nhà trọ trên nền tảng ATB LAND?
            </h2>

            {INTRO_PARAGRAPHS.map((content, idx) => (
              <p
                key={idx}
                className={`text-sm leading-relaxed text-zinc-700 ${
                  idx > 0 && !isIntroExpanded ? 'hidden lg:block' : ''
                }`}
              >
                {content}
              </p>
            ))}

            <button
              type="button"
              onClick={() => setIsIntroExpanded((prev) => !prev)}
              aria-expanded={isIntroExpanded}
              className="inline-flex items-center gap-1 text-sm font-semibold text-teal-600 transition hover:text-teal-700 lg:hidden"
            >
              {isIntroExpanded ? 'Thu gọn' : 'Xem thêm'}
              <ChevronDown
                size={16}
                className={`transition-transform duration-200 ${
                  isIntroExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>

          {/* Cột phải: Hỏi đáp */}
          <div className="border-t border-slate-200/80 pt-8 lg:col-span-8 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
            <div className="mb-5 flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                <HelpCircle size={20} />
              </span>
              <div>
                <h3 className="text-xl font-bold text-teal-600">Hỏi đáp Khách Hàng</h3>
                <p className="text-xs text-slate-500 sm:text-sm">
                  Giải đáp nhanh các thắc mắc thường gặp khi tìm kiếm và đặt chỗ trên ATB LAND
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {CUSTOMER_FAQS.map((item, idx) => (
                <FaqItem
                  key={item.q}
                  item={item}
                  isOpen={openIndex === idx}
                  onToggle={() => setOpenIndex(openIndex === idx ? null : idx)}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}