/* portal-i18n.js — patch PORTALLANG (owner 12/17): the customer portal (portal.grayco-cs.com) in English (the default), Español, العربية
   (right to left), 中文（简体）, 日本語, Tiếng Việt and 한국어. A small 🌐 picker at the top; the choice is kept per customer (their portal
   profile on the server, this device as a fallback); first visit: the browser's language when we have it, else English.

   THE DICTIONARY (D below): the English text the page shows is the key; the value is
       [ Español, العربية, 中文（简体）, 日本語, Tiếng Việt, 한국어 ]
   A text not in D, or an empty place in a row, shows in English — never a key name. Keys with {…} are patterns:
       {x} words that are looked up again · {name} kept as written (a person, a job) · {n} a number · {d} a date · {amt} a dollar amount
   Dates, numbers and amounts are written with Intl in the chosen language; amounts stay in US dollars.
   NOT translated, on purpose: signed papers, contracts, change-order / estimate agreements, the E-SIGN consent, the notice of
   cancellation, lien notices, the terms and privacy pages (they show "This document is in English." instead), and the names, addresses,
   messages and job details people wrote. Texts and e-mails sent to customers stay in English for now.

   ⚠ MACHINE-ASSISTED — HAVE A NATIVE SPEAKER REVIEW every language before relying on it for anything important.
   To add a string: add one row (English key + 6 translations). To add a language: add it to LANGS and COL and a column to every row. */
(function(){
'use strict';
if (window.GCI18N) return;
var D = {
'Home': ['Inicio', 'الرئيسية', '首页', 'ホーム', 'Trang chủ', '홈'],
'Language': ['Idioma', 'اللغة', '语言', '言語', 'Ngôn ngữ', '언어'],
'Documents open in English, as they were written and signed.': ['Los documentos se abren en inglés, tal como se escribieron y firmaron.', 'تُفتح المستندات باللغة الإنجليزية كما كُتبت ووُقّعت.', '文件以英文打开，与撰写和签署时一致。', '書類は作成・署名されたとおり英語で開きます。', 'Tài liệu mở bằng tiếng Anh, đúng như khi được soạn và ký.', '문서는 작성·서명된 그대로 영어로 열립니다.'],
'Hi {name} — your project': ['Hola {name} — su proyecto', 'مرحبًا {name} — مشروعك', '{name}，您好 — 您的项目', '{name} 様 — あなたのプロジェクト', 'Xin chào {name} — dự án của bạn', '{name}님, 안녕하세요 — 고객님의 프로젝트'],
'Sent {d}': ['Enviado {d}', 'أُرسل {d}', '发送于 {d}', '{d} 送信', 'Đã gửi {d}', '{d} 발송'],
/* ── header, tabs, common words ── */
'Photos': ['Fotos', 'الصور', '照片', '写真', 'Hình ảnh', '사진'],
'Documents': ['Documentos', 'المستندات', '文件', '書類', 'Tài liệu', '문서'],
'Payments': ['Pagos', 'المدفوعات', '付款', 'お支払い', 'Thanh toán', '결제'],
'Messages': ['Mensajes', 'الرسائل', '消息', 'メッセージ', 'Tin nhắn', '메시지'],
'Sign out': ['Salir', 'تسجيل الخروج', '退出登录', 'ログアウト', 'Đăng xuất', '로그아웃'],
'Call GrayCo': ['Llamar a GrayCo', 'اتصل بـ GrayCo', '致电 GrayCo', 'GrayCo に電話', 'Gọi GrayCo', 'GrayCo에 전화'],
'Call GrayCo {name}': ['Llamar a GrayCo {name}', 'اتصل بـ GrayCo {name}', '致电 GrayCo {name}', 'GrayCo に電話 {name}', 'Gọi GrayCo {name}', 'GrayCo에 전화 {name}'],
'Portal sections': ['Secciones del portal', 'أقسام البوابة', '门户栏目', 'ポータルの項目', 'Các mục của cổng', '포털 메뉴'],
'App and notifications': ['App y notificaciones', 'التطبيق والإشعارات', '应用和通知', 'アプリと通知', 'Ứng dụng và thông báo', '앱 및 알림'],
'Close': ['Cerrar', 'إغلاق', '关闭', '閉じる', 'Đóng', '닫기'],
'Open': ['Abrir', 'فتح', '打开', '開く', 'Mở', '열기'],
'Send': ['Enviar', 'إرسال', '发送', '送信', 'Gửi', '보내기'],
'Cancel': ['Cancelar', 'إلغاء', '取消', 'キャンセル', 'Hủy', '취소'],
'Save': ['Guardar', 'حفظ', '保存', '保存', 'Lưu', '저장'],
'Back': ['Atrás', 'رجوع', '返回', '戻る', 'Quay lại', '뒤로'],
'‹ Back': ['‹ Atrás', '‹ رجوع', '‹ 返回', '‹ 戻る', '‹ Quay lại', '‹ 뒤로'],
'Remove': ['Quitar', 'إزالة', '移除', '削除', 'Gỡ bỏ', '삭제'],
'Other': ['Otro', 'أخرى', '其他', 'その他', 'Khác', '기타'],
'Yes': ['Sí', 'نعم', '是', 'はい', 'Có', '예'],
'No': ['No', 'لا', '否', 'いいえ', 'Không', '아니요'],
'Done': ['Listo', 'تم', '完成', '完了', 'Xong', '완료'],
'OK': ['OK', 'حسنًا', '好的', 'OK', 'OK', '확인'],
'Got it': ['Entendido', 'فهمت', '知道了', 'わかりました', 'Đã hiểu', '확인했습니다'],
'Not now': ['Ahora no', 'ليس الآن', '以后再说', '今はしない', 'Để sau', '나중에'],
'Try again': ['Intentar otra vez', 'حاول مرة أخرى', '重试', 'もう一度試す', 'Thử lại', '다시 시도'],
'Try again now': ['Intentar ahora', 'حاول الآن', '立即重试', '今すぐ再試行', 'Thử lại ngay', '지금 다시 시도'],
'Today': ['Hoy', 'اليوم', '今天', '今日', 'Hôm nay', '오늘'],
'Yesterday': ['Ayer', 'أمس', '昨天', '昨日', 'Hôm qua', '어제'],
'You': ['Usted', 'أنت', '您', 'あなた', 'Bạn', '나'],
'Read': ['Leído', 'مقروءة', '已读', '既読', 'Đã xem', '읽음'],
'Sent': ['Enviado', 'أُرسل', '已发送', '送信済み', 'Đã gửi', '발송됨'],
'Sending…': ['Enviando…', 'جارٍ الإرسال…', '正在发送…', '送信中…', 'Đang gửi…', '보내는 중…'],
'Saving…': ['Guardando…', 'جارٍ الحفظ…', '正在保存…', '保存中…', 'Đang lưu…', '저장 중…'],
'Opening…': ['Abriendo…', 'جارٍ الفتح…', '正在打开…', '開いています…', 'Đang mở…', '여는 중…'],
'Loading…': ['Cargando…', 'جارٍ التحميل…', '正在加载…', '読み込み中…', 'Đang tải…', '불러오는 중…'],
'Name': ['Nombre', 'الاسم', '姓名', 'お名前', 'Tên', '이름'],
'Address': ['Dirección', 'العنوان', '地址', '住所', 'Địa chỉ', '주소'],
'Phone': ['Teléfono', 'الهاتف', '电话', '電話', 'Điện thoại', '전화'],
'Email': ['Correo', 'البريد الإلكتروني', '电子邮件', 'メール', 'Email', '이메일'],
'E-mail': ['Correo', 'البريد الإلكتروني', '电子邮件', 'メール', 'Email', '이메일'],
'Call': ['Llamar', 'اتصال', '打电话', '電話', 'Gọi', '전화'],
'Text': ['Mensaje de texto', 'رسالة نصية', '发短信', 'ショートメール', 'Nhắn tin', '문자'],
'PDF': ['PDF', 'PDF', 'PDF', 'PDF', 'PDF', 'PDF'],
'Job {name}': ['Trabajo {name}', 'المشروع {name}', '工程 {name}', '工事 {name}', 'Công trình {name}', '공사 {name}'],
'PO {name}': ['Orden {name}', 'رقم الطلب {name}', '订单 {name}', '注文番号 {name}', 'Mã đơn {name}', '주문번호 {name}'],
'Your project': ['Su proyecto', 'مشروعك', '您的项目', 'あなたのプロジェクト', 'Dự án của bạn', '고객님의 프로젝트'],
'your GrayCo team': ['su equipo de GrayCo', 'فريقك في GrayCo', '您的 GrayCo 团队', 'GrayCo の担当チーム', 'đội ngũ GrayCo của bạn', 'GrayCo 담당 팀'],
'{name} · your GrayCo team': ['{name} · su equipo de GrayCo', '{name} · فريقك في GrayCo', '{name} · 您的 GrayCo 团队', '{name} · GrayCo の担当チーム', '{name} · đội ngũ GrayCo của bạn', '{name} · GrayCo 담당 팀'],
'Customer Portal Terms of Use': ['Términos de uso del portal (en inglés)', 'شروط استخدام البوابة (بالإنجليزية)', '门户使用条款（英文）', 'ポータル利用規約（英語）', 'Điều khoản sử dụng cổng (tiếng Anh)', '포털 이용약관(영문)'],
'Privacy': ['Privacidad (en inglés)', 'الخصوصية (بالإنجليزية)', '隐私（英文）', 'プライバシー（英語）', 'Quyền riêng tư (tiếng Anh)', '개인정보(영문)'],
'E-SIGN Disclosure': ['Aviso E-SIGN (en inglés)', 'إفصاح التوقيع الإلكتروني (بالإنجليزية)', '电子签名披露（英文）', '電子署名の説明（英語）', 'Thông báo chữ ký điện tử (tiếng Anh)', '전자서명 고지(영문)'],
'Form rev. {name}': ['Versión del formulario {name}', 'إصدار النموذج {name}', '表格版本 {name}', '書式版 {name}', 'Phiên bản mẫu {name}', '양식 버전 {name}'],
/* ── the app card ── */
'Use it like an app': ['Úselo como una app', 'استخدمها كتطبيق', '像应用一样使用', 'アプリのように使えます', 'Dùng như một ứng dụng', '앱처럼 사용하세요'],
"— add GrayCo Portal to your phone's home screen.": ['— agregue el Portal GrayCo a la pantalla de inicio de su teléfono.', '— أضف بوابة GrayCo إلى الشاشة الرئيسية لهاتفك.', '— 把 GrayCo 门户添加到手机主屏幕。', '— GrayCo ポータルをスマホのホーム画面に追加しましょう。', '— thêm Cổng GrayCo vào màn hình chính của điện thoại.', '— GrayCo 포털을 휴대폰 홈 화면에 추가하세요.'],
'How?': ['¿Cómo?', 'كيف؟', '怎么做？', '方法は？', 'Làm sao?', '방법은?'],
/* ── welcome card ── */
'Welcome to your GrayCo portal': ['Bienvenido a su portal GrayCo', 'مرحبًا بك في بوابة GrayCo', '欢迎使用您的 GrayCo 门户', 'GrayCo ポータルへようこそ', 'Chào mừng bạn đến với cổng GrayCo', 'GrayCo 포털에 오신 것을 환영합니다'],
'Welcome to your GrayCo Portal': ['Bienvenido a su Portal GrayCo', 'مرحبًا بك في بوابة GrayCo', '欢迎使用您的 GrayCo 门户', 'GrayCo ポータルへようこそ', 'Chào mừng bạn đến với cổng GrayCo', 'GrayCo 포털에 오신 것을 환영합니다'],
'Thank you for choosing GrayCo! Everything about your project is right here, on your phone or computer.': ['¡Gracias por elegir GrayCo! Todo sobre su proyecto está aquí, en su teléfono o computadora.', 'شكرًا لاختيارك GrayCo! كل ما يخص مشروعك موجود هنا، على هاتفك أو حاسوبك.', '感谢您选择 GrayCo！有关您项目的一切都在这里，手机或电脑都能看。', 'GrayCo をお選びいただきありがとうございます。プロジェクトのことはすべてここで、スマホでもパソコンでも確認できます。', 'Cảm ơn bạn đã chọn GrayCo! Mọi thông tin về dự án đều ở đây, trên điện thoại hoặc máy tính.', 'GrayCo를 선택해 주셔서 감사합니다! 프로젝트의 모든 것을 휴대폰이나 컴퓨터에서 여기서 확인하세요.'],
'Your schedule': ['Su calendario', 'جدولك الزمني', '您的日程', 'スケジュール', 'Lịch của bạn', '일정'],
'See where your project stands and when we are coming.': ['Vea cómo va su proyecto y cuándo vamos.', 'اعرف أين وصل مشروعك ومتى سنأتي.', '查看项目进展以及我们何时上门。', 'プロジェクトの進み具合と、いつ伺うかがわかります。', 'Xem dự án đang ở đâu và khi nào chúng tôi đến.', '프로젝트 진행 상황과 방문 일정을 확인하세요.'],
'Progress photos from the job, as the work goes.': ['Fotos del avance del trabajo, a medida que se hace.', 'صور التقدم من موقع العمل أولًا بأول.', '施工进度照片，随工程更新。', '工事の進み具合の写真を、作業に合わせてお届けします。', 'Hình ảnh tiến độ công trình, cập nhật theo công việc.', '작업 진행에 따라 현장 사진을 볼 수 있습니다.'],
'Sign your estimate and change orders': ['Firme su presupuesto y órdenes de cambio', 'وقّع عرض السعر وأوامر التغيير', '签署报价单和变更单', '見積書と変更注文書に署名', 'Ký báo giá và lệnh thay đổi', '견적서와 변경 주문서에 서명'],
'Read and sign online — no printing, no scanning.': ['Lea y firme en línea — sin imprimir ni escanear.', 'اقرأ ووقّع عبر الإنترنت — بلا طباعة ولا مسح ضوئي.', '在线阅读和签署——无需打印或扫描。', 'オンラインで読んで署名 — 印刷もスキャンも不要です。', 'Đọc và ký trực tuyến — không cần in, không cần quét.', '온라인으로 읽고 서명하세요 — 인쇄도 스캔도 필요 없습니다.'],
'Invoices': ['Facturas', 'الفواتير', '发票', '請求書', 'Hóa đơn', '청구서'],
'See each invoice and how to pay.': ['Vea cada factura y cómo pagar.', 'اطّلع على كل فاتورة وطريقة الدفع.', '查看每张发票和付款方式。', '請求書ごとの内容とお支払い方法を確認できます。', 'Xem từng hóa đơn và cách thanh toán.', '청구서별 내용과 결제 방법을 확인하세요.'],
'Message your project manager right from here.': ['Escríbale a su gerente de proyecto desde aquí.', 'راسل مدير مشروعك من هنا مباشرة.', '直接在这里给您的项目经理发消息。', 'ここから担当のプロジェクトマネージャーにメッセージを送れます。', 'Nhắn tin cho quản lý dự án ngay tại đây.', '여기서 바로 프로젝트 매니저에게 메시지를 보내세요.'],
'Your project manager:': ['Su gerente de proyecto:', 'مدير مشروعك:', '您的项目经理：', '担当プロジェクトマネージャー：', 'Quản lý dự án của bạn:', '담당 프로젝트 매니저:'],
'Your project manager': ['Su gerente de proyecto', 'مدير مشروعك', '您的项目经理', '担当プロジェクトマネージャー', 'Quản lý dự án của bạn', '담당 프로젝트 매니저'],
'Your Project Manager': ['Su Gerente de Proyecto', 'مدير مشروعك', '您的项目经理', '担当プロジェクトマネージャー', 'Quản lý dự án của bạn', '담당 프로젝트 매니저'],
/* ── how did you hear ── */
'How did you hear about us?': ['¿Cómo supo de nosotros?', 'كيف عرفت عنّا؟', '您是怎么知道我们的？', '当社を何で知りましたか？', 'Bạn biết đến chúng tôi qua đâu?', '저희를 어떻게 알게 되셨나요?'],
'One tap helps a small local business a lot — thank you!': ['Un toque ayuda mucho a un pequeño negocio local — ¡gracias!', 'نقرة واحدة تساعد شركة محلية صغيرة كثيرًا — شكرًا لك!', '轻点一下，对本地小企业帮助很大——谢谢！', 'ワンタップが地元の小さな会社の大きな助けになります。ありがとうございます！', 'Một lần chạm giúp doanh nghiệp nhỏ địa phương rất nhiều — cảm ơn bạn!', '한 번의 선택이 지역 소상공인에게 큰 도움이 됩니다. 감사합니다!'],
'Google': ['Google', 'Google', 'Google', 'Google', 'Google', 'Google'],
'Facebook': ['Facebook', 'Facebook', 'Facebook', 'Facebook', 'Facebook', 'Facebook'],
'A friend or neighbor (referral)': ['Un amigo o vecino (recomendación)', 'صديق أو جار (توصية)', '朋友或邻居（推荐）', '友人やご近所（ご紹介）', 'Bạn bè hoặc hàng xóm (giới thiệu)', '친구나 이웃(소개)'],
'Yard sign': ['Letrero en un jardín', 'لافتة في حديقة', '院子里的广告牌', '庭の看板', 'Biển quảng cáo trước nhà', '마당 간판'],
'Our truck': ['Nuestro camión', 'شاحنتنا', '我们的工程车', '当社のトラック', 'Xe tải của chúng tôi', '저희 트럭'],
'Repeat customer': ['Ya era cliente', 'عميل سابق', '老客户', '以前からのお客様', 'Khách hàng cũ', '재방문 고객'],
'Insurance company': ['Compañía de seguros', 'شركة التأمين', '保险公司', '保険会社', 'Công ty bảo hiểm', '보험사'],
'Who referred you? (so we can thank them)': ['¿Quién lo recomendó? (para darle las gracias)', 'من أوصى بنا؟ (لنشكره)', '是谁推荐的？（我们好向他道谢）', 'どなたのご紹介ですか？（お礼のため）', 'Ai đã giới thiệu bạn? (để chúng tôi cảm ơn)', '누가 소개해 주셨나요? (감사 인사를 위해)'],
'Thank you!': ['¡Gracias!', 'شكرًا لك!', '谢谢！', 'ありがとうございます！', 'Cảm ơn bạn!', '감사합니다!'],
/* ── papers to sign (the card around the legal text) ── */
'You have {n} papers to sign.': ['Tiene {n} documentos para firmar.', 'لديك {n} مستندات للتوقيع.', '您有 {n} 份文件待签署。', '署名が必要な書類が {n} 件あります。', 'Bạn có {n} giấy tờ cần ký.', '서명할 서류가 {n}건 있습니다.'],
'You have 1 paper to sign.': ['Tiene 1 documento para firmar.', 'لديك مستند واحد للتوقيع.', '您有 1 份文件待签署。', '署名が必要な書類が 1 件あります。', 'Bạn có 1 giấy tờ cần ký.', '서명할 서류가 1건 있습니다.'],
'You have {n} papers to sign — open the job marked ✍️.': ['Tiene {n} documentos para firmar — abra el trabajo marcado con ✍️.', 'لديك {n} مستندات للتوقيع — افتح المشروع المعلَّم بـ ✍️.', '您有 {n} 份文件待签署——请打开标有 ✍️ 的工程。', '署名が必要な書類が {n} 件あります — ✍️ の付いた工事を開いてください。', 'Bạn có {n} giấy tờ cần ký — mở công trình có dấu ✍️.', '서명할 서류가 {n}건 있습니다 — ✍️ 표시된 공사를 여세요.'],
'Sign now': ['Firmar ahora', 'وقّع الآن', '立即签署', '今すぐ署名', 'Ký ngay', '지금 서명'],
'Papers to sign ({n})': ['Documentos para firmar ({n})', 'مستندات للتوقيع ({n})', '待签文件（{n}）', '署名する書類（{n}）', 'Giấy tờ cần ký ({n})', '서명할 서류 ({n})'],
'{n} to sign': ['{n} por firmar', '{n} للتوقيع', '{n} 份待签', '署名待ち {n} 件', '{n} cần ký', '서명 대기 {n}건'],
'To sign': ['Por firmar', 'للتوقيع', '待签署', '署名待ち', 'Cần ký', '서명 대기'],
'Change order: {name}': ['Orden de cambio: {name}', 'أمر تغيير: {name}', '变更单：{name}', '変更注文書：{name}', 'Lệnh thay đổi: {name}', '변경 주문서: {name}'],
'Estimate: {name}': ['Presupuesto: {name}', 'عرض سعر: {name}', '报价单：{name}', '見積書：{name}', 'Báo giá: {name}', '견적서: {name}'],
'Contract: {name}': ['Contrato: {name}', 'عقد: {name}', '合同：{name}', '契約書：{name}', 'Hợp đồng: {name}', '계약서: {name}'],
'Change to your contract: {amt}': ['Cambio a su contrato: {amt}', 'تغيير على عقدك: {amt}', '合同金额变更：{amt}', '契約金額の変更：{amt}', 'Thay đổi hợp đồng: {amt}', '계약 금액 변경: {amt}'],
'Amount: {amt}': ['Monto: {amt}', 'المبلغ: {amt}', '金额：{amt}', '金額：{amt}', 'Số tiền: {amt}', '금액: {amt}'],
'Your full name': ['Su nombre completo', 'اسمك الكامل', '您的全名', 'フルネーム', 'Họ và tên', '성명'],
'Type your full name': ['Escriba su nombre completo', 'اكتب اسمك الكامل', '输入您的全名', 'フルネームを入力', 'Nhập họ và tên', '성명을 입력하세요'],
'Draw your signature (or leave it blank and tap Sign to accept with your typed name):': ['Dibuje su firma (o déjelo en blanco y toque Firmar para aceptar con su nombre escrito):', 'ارسم توقيعك (أو اتركه فارغًا واضغط «وقّع» للقبول باسمك المكتوب):', '手写签名（或留空，点击“签署”以您输入的姓名确认）：', '署名を手書きしてください（空欄のまま「署名」を押すと、入力したお名前で承諾できます）：', 'Vẽ chữ ký (hoặc để trống và chạm Ký để chấp nhận bằng tên đã nhập):', '서명을 그려 주세요(비워 두고 서명을 누르면 입력한 이름으로 승인됩니다):'],
'Draw your signature here': ['Dibuje su firma aquí', 'ارسم توقيعك هنا', '在此手写签名', 'ここに署名してください', 'Vẽ chữ ký tại đây', '여기에 서명하세요'],
'Clear signature': ['Borrar firma', 'مسح التوقيع', '清除签名', '署名を消す', 'Xóa chữ ký', '서명 지우기'],
'Sign': ['Firmar', 'وقّع', '签署', '署名', 'Ký', '서명'],
'I will not sign this': ['No voy a firmar esto', 'لن أوقّع هذا', '我不签署', '署名しません', 'Tôi sẽ không ký', '서명하지 않겠습니다'],
'Tell your Project Manager why (a few words)': ['Dígale a su gerente de proyecto por qué (en pocas palabras)', 'أخبر مدير مشروعك بالسبب (بكلمات قليلة)', '告诉项目经理原因（几句话即可）', '理由を担当者にお知らせください（ひとこと）', 'Cho quản lý dự án biết lý do (vài chữ)', '프로젝트 매니저에게 이유를 알려 주세요(짧게)'],
'Tell your Project Manager why (optional)': ['Dígale a su gerente de proyecto por qué (opcional)', 'أخبر مدير مشروعك بالسبب (اختياري)', '告诉项目经理原因（可选）', '理由を担当者にお知らせください（任意）', 'Cho quản lý dự án biết lý do (không bắt buộc)', '프로젝트 매니저에게 이유를 알려 주세요(선택)'],
'Why you will not sign': ['Por qué no va a firmar', 'سبب عدم التوقيع', '不签署的原因', '署名しない理由', 'Lý do không ký', '서명하지 않는 이유'],
'Why you will not sign (optional)': ['Por qué no va a firmar (opcional)', 'سبب عدم التوقيع (اختياري)', '不签署的原因（可选）', '署名しない理由（任意）', 'Lý do không ký (không bắt buộc)', '서명하지 않는 이유(선택)'],
'Read the estimate': ['Leer el presupuesto', 'اقرأ عرض السعر', '阅读报价单', '見積書を読む', 'Đọc báo giá', '견적서 읽기'],
'Read the contract': ['Leer el contrato', 'اقرأ العقد', '阅读合同', '契約書を読む', 'Đọc hợp đồng', '계약서 읽기'],
'Read the change order': ['Leer la orden de cambio', 'اقرأ أمر التغيير', '阅读变更单', '変更注文書を読む', 'Đọc lệnh thay đổi', '변경 주문서 읽기'],
'Read the paper': ['Leer el documento', 'اقرأ المستند', '阅读文件', '書類を読む', 'Đọc giấy tờ', '서류 읽기'],
'Mobile number for texts': ['Número de celular para mensajes de texto', 'رقم الجوال للرسائل النصية', '接收短信的手机号码', 'ショートメール用の携帯番号', 'Số di động nhận tin nhắn', '문자 받을 휴대폰 번호'],
'Signed papers': ['Documentos firmados', 'المستندات الموقّعة', '已签文件', '署名済みの書類', 'Giấy tờ đã ký', '서명한 서류'],
'Signed': ['Firmado', 'موقّع', '已签署', '署名済み', 'Đã ký', '서명 완료'],
'✓ Signed': ['✓ Firmado', '✓ موقّع', '✓ 已签署', '✓ 署名済み', '✓ Đã ký', '✓ 서명 완료'],
'Signed by {name} on {d}': ['Firmado por {name} el {d}', 'وقّعه {name} في {d}', '{name} 于 {d} 签署', '{name} 様が {d} に署名', '{name} đã ký ngày {d}', '{name}님이 {d}에 서명'],
'Open my signed copy': ['Abrir mi copia firmada', 'افتح نسختي الموقّعة', '打开我的签署副本', '署名済みの控えを開く', 'Mở bản đã ký của tôi', '서명본 열기'],
'Questions about a paper? Call {name} at {name2} or the office at {name3}.': ['¿Preguntas sobre un documento? Llame a {name} al {name2} o a la oficina al {name3}.', 'لديك سؤال عن مستند؟ اتصل بـ {name} على {name2} أو بالمكتب على {name3}.', '对文件有疑问？请致电 {name}（{name2}）或办公室（{name3}）。', '書類についてのご質問は {name}（{name2}）または事務所（{name3}）までお電話ください。', 'Có thắc mắc về giấy tờ? Gọi {name} theo số {name2} hoặc văn phòng theo số {name3}.', '서류에 대해 궁금하신가요? {name}({name2}) 또는 사무실({name3})로 전화하세요.'],
'Signed! Your copy is in your portal and on its way to your e-mail.': ['¡Firmado! Su copia está en su portal y va en camino a su correo.', 'تم التوقيع! نسختك في بوابتك وفي طريقها إلى بريدك.', '已签署！您的副本已存入门户，并会发送到您的邮箱。', '署名しました！控えはポータルにあり、メールでもお送りします。', 'Đã ký! Bản của bạn có trong cổng và đang được gửi tới email.', '서명 완료! 사본은 포털에 있으며 이메일로도 보내 드립니다.'],
/* ── home record & selections ── */
'Home record & selections': ['Registro de su casa y selecciones', 'سجل المنزل والاختيارات', '房屋档案与选材', '住まいの記録と仕様選び', 'Hồ sơ nhà và lựa chọn', '주택 기록 및 선택'],
"Your home's colors and materials, room by room — what you have now and what you may want. We keep it with your house for every project.": ['Los colores y materiales de su casa, cuarto por cuarto — lo que tiene ahora y lo que quizá quiera. Lo guardamos con su casa para cada proyecto.', 'ألوان منزلك وموادّه، غرفةً غرفة — ما لديك الآن وما قد ترغب فيه. نحتفظ به مع منزلك لكل مشروع.', '按房间记录您家的颜色和材料——现有的和想要的。我们会把它随房屋保存，供每个项目使用。', 'お部屋ごとの色と素材 — 今のものと、ご希望のもの。工事のたびに使えるよう、住まいの記録として保管します。', 'Màu sắc và vật liệu trong nhà bạn, từng phòng — những gì đang có và những gì bạn muốn. Chúng tôi lưu lại cho mọi dự án.', '방별 색상과 자재 — 지금 있는 것과 원하시는 것. 모든 공사에 쓰이도록 주택 기록으로 보관합니다.'],
'Your home, room by room': ['Su casa, cuarto por cuarto', 'منزلك، غرفةً غرفة', '您的房屋（按房间）', 'お部屋ごとの住まい', 'Nhà bạn, từng phòng', '방별 우리 집'],
'Nothing here yet. Add the colors and materials in your home, or the ones you may want.': ['Todavía no hay nada. Agregue los colores y materiales de su casa, o los que quizá quiera.', 'لا يوجد شيء بعد. أضف ألوان منزلك وموادّه، أو ما قد ترغب فيه.', '这里还没有内容。添加您家的颜色和材料，或您想要的。', 'まだ何もありません。お住まいの色や素材、またはご希望のものを追加してください。', 'Chưa có gì. Thêm màu sắc và vật liệu trong nhà bạn, hoặc những gì bạn muốn.', '아직 없습니다. 집의 색상과 자재, 또는 원하시는 것을 추가하세요.'],
'Add a color or material': ['Agregar un color o material', 'أضف لونًا أو مادة', '添加颜色或材料', '色や素材を追加', 'Thêm màu hoặc vật liệu', '색상 또는 자재 추가'],
/* ── new message ── */
'1 new message from GrayCo': ['1 mensaje nuevo de GrayCo', 'رسالة جديدة واحدة من GrayCo', '1 条来自 GrayCo 的新消息', 'GrayCo から新しいメッセージが 1 件', '1 tin nhắn mới từ GrayCo', 'GrayCo의 새 메시지 1건'],
'{n} new messages from GrayCo': ['{n} mensajes nuevos de GrayCo', '{n} رسائل جديدة من GrayCo', '{n} 条来自 GrayCo 的新消息', 'GrayCo から新しいメッセージが {n} 件', '{n} tin nhắn mới từ GrayCo', 'GrayCo의 새 메시지 {n}건'],
'1 new question from GrayCo': ['1 pregunta nueva de GrayCo', 'سؤال جديد واحد من GrayCo', '1 个来自 GrayCo 的新问题', 'GrayCo から新しい質問が 1 件', '1 câu hỏi mới từ GrayCo', 'GrayCo의 새 질문 1건'],
'{n} new questions from GrayCo': ['{n} preguntas nuevas de GrayCo', '{n} أسئلة جديدة من GrayCo', '{n} 个来自 GrayCo 的新问题', 'GrayCo から新しい質問が {n} 件', '{n} câu hỏi mới từ GrayCo', 'GrayCo의 새 질문 {n}건'],
'Read it in Messages.': ['Léalo en Mensajes.', 'اقرأها في الرسائل.', '请在“消息”中查看。', '「メッセージ」でご確認ください。', 'Xem trong mục Tin nhắn.', '메시지에서 확인하세요.'],
'Open messages': ['Abrir mensajes', 'افتح الرسائل', '打开消息', 'メッセージを開く', 'Mở tin nhắn', '메시지 열기'],
/* ── estimates ── */
'Estimate #{name}': ['Presupuesto #{name}', 'عرض سعر رقم {name}', '报价单 #{name}', '見積書 #{name}', 'Báo giá #{name}', '견적서 #{name}'],
'Estimate': ['Presupuesto', 'عرض سعر', '报价单', '見積書', 'Báo giá', '견적서'],
'Bid / Proposal': ['Oferta / Propuesta', 'عطاء / عرض', '投标 / 提案', '入札 / 提案書', 'Hồ sơ thầu / Đề xuất', '입찰 / 제안서'],
'Bid / Proposal #{name}': ['Oferta / Propuesta #{name}', 'عطاء / عرض رقم {name}', '投标 / 提案 #{name}', '入札 / 提案書 #{name}', 'Hồ sơ thầu / Đề xuất #{name}', '입찰 / 제안서 #{name}'],
'Accepted': ['Aceptado', 'مقبول', '已接受', '承諾済み', 'Đã chấp nhận', '수락됨'],
'Accepted {d}': ['Aceptado {d}', 'قُبل في {d}', '{d} 已接受', '{d} 承諾', 'Đã chấp nhận {d}', '{d} 수락'],
'Declined': ['Rechazado', 'مرفوض', '已拒绝', '辞退', 'Đã từ chối', '거절됨'],
'Viewed': ['Visto', 'تمت المشاهدة', '已查看', '閲覧済み', 'Đã xem', '열람함'],
'Draft': ['Borrador', 'مسودة', '草稿', '下書き', 'Bản nháp', '초안'],
'version {n}': ['versión {n}', 'الإصدار {n}', '第 {n} 版', '第 {n} 版', 'phiên bản {n}', '버전 {n}'],
'View PDF': ['Ver PDF', 'عرض PDF', '查看 PDF', 'PDF を見る', 'Xem PDF', 'PDF 보기'],
'Accept & sign': ['Aceptar y firmar', 'اقبل ووقّع', '接受并签署', '承諾して署名', 'Chấp nhận và ký', '수락 및 서명'],
'Accept & sign the bid': ['Aceptar y firmar la oferta', 'اقبل العطاء ووقّعه', '接受并签署投标', '入札を承諾して署名', 'Chấp nhận và ký hồ sơ thầu', '입찰 수락 및 서명'],
'Ask a question': ['Hacer una pregunta', 'اطرح سؤالًا', '提个问题', '質問する', 'Đặt câu hỏi', '질문하기'],
'Your project manager will send it to you to sign — or ask a question below.': ['Su gerente de proyecto se lo enviará para firmar — o haga una pregunta abajo.', 'سيرسله إليك مدير مشروعك للتوقيع — أو اطرح سؤالًا أدناه.', '项目经理会把它发给您签署——也可以在下方提问。', '署名用に担当者からお送りします — ご質問は下からどうぞ。', 'Quản lý dự án sẽ gửi để bạn ký — hoặc đặt câu hỏi bên dưới.', '프로젝트 매니저가 서명용으로 보내 드립니다 — 또는 아래에서 질문하세요.'],
'Demolition': ['Demolición', 'الهدم', '拆除', '解体', 'Phá dỡ', '철거'],
'Cabinets': ['Gabinetes', 'الخزائن', '橱柜', 'キャビネット', 'Tủ bếp', '캐비닛'],
'Countertops': ['Encimeras', 'أسطح العمل', '台面', 'カウンター天板', 'Mặt bàn bếp', '조리대 상판'],
'Flooring': ['Pisos', 'الأرضيات', '地板', '床材', 'Sàn nhà', '바닥재'],
'Paint & trim': ['Pintura y molduras', 'الدهان والحواف', '油漆与装饰线条', '塗装と見切り', 'Sơn và nẹp viền', '도장 및 몰딩'],
'Roofing': ['Techos', 'الأسقف', '屋顶', '屋根', 'Mái nhà', '지붕'],
'Total': ['Total', 'الإجمالي', '合计', '合計', 'Tổng cộng', '합계'],
'Subtotal': ['Subtotal', 'المجموع الفرعي', '小计', '小計', 'Tạm tính', '소계'],
'Tax': ['Impuesto', 'الضريبة', '税', '税', 'Thuế', '세금'],
/* ── where your job is ── */
'Where your job is': ['Cómo va su trabajo', 'أين وصل مشروعك', '工程进度', '工事の進み具合', 'Công trình đang ở đâu', '공사 진행 상황'],
'In progress': ['En progreso', 'قيد التنفيذ', '进行中', '施工中', 'Đang thi công', '진행 중'],
'In Progress': ['En progreso', 'قيد التنفيذ', '进行中', '施工中', 'Đang thi công', '진행 중'],
'Estimate sent': ['Presupuesto enviado', 'أُرسل عرض السعر', '已发送报价', '見積書送付済み', 'Đã gửi báo giá', '견적서 발송'],
'Contract signed + scheduled': ['Contrato firmado + programado', 'تم توقيع العقد + تحديد الموعد', '合同已签 + 已排期', '契約締結＋日程決定', 'Đã ký hợp đồng + lên lịch', '계약 체결 + 일정 확정'],
'In progress — now': ['En progreso — ahora', 'قيد التنفيذ — الآن', '进行中——当前', '施工中 — 現在', 'Đang thi công — hiện tại', '진행 중 — 현재'],
'{x} — now': ['{x} — ahora', '{x} — الآن', '{x}——当前', '{x} — 現在', '{x} — hiện tại', '{x} — 현재'],
'Punch list': ['Lista de detalles finales', 'قائمة اللمسات الأخيرة', '收尾清单', '最終手直しリスト', 'Danh sách hoàn thiện', '마무리 점검 목록'],
'Final invoice': ['Factura final', 'الفاتورة النهائية', '最终发票', '最終請求書', 'Hóa đơn cuối', '최종 청구서'],
'Closed': ['Cerrado', 'مغلق', '已结束', '完了', 'Đã đóng', '종료'],
'Complete': ['Terminado', 'مكتمل', '已完成', '完了', 'Hoàn thành', '완료'],
'Scheduled': ['Programado', 'تم تحديد الموعد', '已排期', '日程決定', 'Đã lên lịch', '일정 확정'],
/* ── updates, PM, crew ── */
'Updates from your team': ['Novedades de su equipo', 'مستجدات من فريقك', '团队的最新动态', 'チームからのお知らせ', 'Cập nhật từ đội ngũ', '팀의 소식'],
'Talk to the crew directly': ['Hable directamente con el equipo', 'تحدّث مع فريق العمل مباشرة', '直接联系施工人员', '職人さんと直接話す', 'Nói chuyện trực tiếp với đội thợ', '작업팀과 직접 연락하기'],
'Want the phone numbers of the trades working on your job? Ask — your Project Manager approves it.': ['¿Quiere los teléfonos de los oficios que trabajan en su obra? Pídalos — su gerente de proyecto lo aprueba.', 'هل تريد أرقام هواتف الحرفيين العاملين في مشروعك؟ اطلبها — ويوافق عليها مدير مشروعك.', '想要在您工地施工的各工种的电话吗？提出申请——由项目经理批准。', '工事に入る職人さんの電話番号が必要ですか？お申し込みください — 担当者が承認します。', 'Muốn có số điện thoại của các thợ đang làm công trình? Hãy yêu cầu — quản lý dự án sẽ duyệt.', '공사하는 업체들의 전화번호가 필요하신가요? 요청하시면 프로젝트 매니저가 승인합니다.'],
'Request your trade contacts': ['Pedir los contactos de los oficios', 'اطلب أرقام الحرفيين', '申请各工种联系方式', '職人さんの連絡先を申し込む', 'Yêu cầu liên hệ của thợ', '업체 연락처 요청'],
'Your crew': ['Su equipo de trabajo', 'فريق العمل', '您的施工队', '担当の職人', 'Đội thợ của bạn', '작업팀'],
'See your job photos': ['Ver las fotos de su trabajo', 'شاهد صور مشروعك', '查看工程照片', '工事の写真を見る', 'Xem hình công trình', '공사 사진 보기'],
'Every photo of your job': ['Todas las fotos de su trabajo', 'كل صور مشروعك', '工程的全部照片', '工事のすべての写真', 'Tất cả hình công trình', '공사의 모든 사진'],
/* ── your info ── */
'Your info': ['Sus datos', 'بياناتك', '您的信息', 'お客様情報', 'Thông tin của bạn', '내 정보'],
'Something wrong?': ['¿Algo está mal?', 'هل هناك خطأ؟', '信息有误？', '間違いがありますか？', 'Có gì sai?', '잘못된 정보가 있나요?'],
'Call us to change it': ['Llámenos para cambiarlo', 'اتصل بنا لتعديله', '请致电我们修改', 'お電話で変更をお知らせください', 'Gọi chúng tôi để sửa', '변경은 전화로 알려 주세요'],
'How to reach us': ['Cómo comunicarse con nosotros', 'كيف تتواصل معنا', '联系方式', '連絡先', 'Cách liên hệ', '연락 방법'],
'Questions or scheduling: office {name}, text {name2}, or your GrayCo Portal.': ['Preguntas o citas: oficina {name}, texto {name2}, o su Portal GrayCo.', 'للأسئلة أو المواعيد: المكتب {name}، الرسائل النصية {name2}، أو بوابة GrayCo.', '咨询或预约：办公室 {name}，短信 {name2}，或通过 GrayCo 门户。', 'ご質問・日程：事務所 {name}、ショートメール {name2}、または GrayCo ポータル。', 'Câu hỏi hoặc lịch hẹn: văn phòng {name}, nhắn tin {name2}, hoặc Cổng GrayCo.', '문의 또는 일정: 사무실 {name}, 문자 {name2}, 또는 GrayCo 포털.'],
'Payments and billing:': ['Pagos y facturación:', 'المدفوعات والفواتير:', '付款与账单：', 'お支払い・請求：', 'Thanh toán và hóa đơn:', '결제 및 청구:'],
'Emergency (water, fire): call {name} (24/7).': ['Emergencia (agua, fuego): llame al {name} (24/7).', 'الطوارئ (مياه، حريق): اتصل على {name} (على مدار الساعة).', '紧急情况（漏水、火灾）：请拨打 {name}（全天候）。', '緊急時（水漏れ・火災）：{name} へお電話ください（24時間）。', 'Khẩn cấp (nước, cháy): gọi {name} (24/7).', '긴급(누수, 화재): {name}로 전화하세요(24시간).'],
/* ── warranty ── */
'Roof warranty — {n} years': ['Garantía del techo — {n} años', 'ضمان السقف — {n} سنوات', '屋顶保修——{n} 年', '屋根の保証 — {n} 年', 'Bảo hành mái — {n} năm', '지붕 보증 — {n}년'],
'Starts the day your job is complete.': ['Empieza el día en que se termina su trabajo.', 'يبدأ يوم اكتمال مشروعك.', '从工程完工当天开始。', '工事完了の日から始まります。', 'Bắt đầu từ ngày công trình hoàn thành.', '공사가 끝나는 날부터 시작됩니다.'],
'Report an issue': ['Reportar un problema', 'أبلغ عن مشكلة', '报告问题', '不具合を報告', 'Báo sự cố', '문제 신고'],
'Your warranty': ['Su garantía', 'ضمانك', '您的保修', '保証', 'Bảo hành của bạn', '보증'],
/* ── household / team ── */
'Household': ['Su hogar', 'أفراد المنزل', '家庭成员', 'ご家族', 'Thành viên gia đình', '가족 구성원'],
'My team': ['Mi equipo', 'فريقي', '我的团队', '自分のチーム', 'Nhóm của tôi', '내 팀'],
'Add the people in your home who should see this project too. Each signs in with their own e-mail or mobile number.': ['Agregue a las personas de su hogar que también deben ver este proyecto. Cada una entra con su propio correo o celular.', 'أضف من يسكن معك ممن يجب أن يطّلعوا على هذا المشروع أيضًا. يسجّل كلٌّ منهم الدخول ببريده أو رقم جواله.', '添加也需要查看此项目的家人。每人用自己的邮箱或手机号登录。', 'このプロジェクトを一緒に見るご家族を追加してください。それぞれご自分のメールか携帯番号でログインします。', 'Thêm người trong nhà cũng cần xem dự án này. Mỗi người đăng nhập bằng email hoặc số di động của mình.', '이 프로젝트를 함께 볼 가족을 추가하세요. 각자 본인 이메일이나 휴대폰 번호로 로그인합니다.'],
'Account holder · You': ['Titular de la cuenta · Usted', 'صاحب الحساب · أنت', '账户持有人 · 您', 'アカウント名義人 · あなた', 'Chủ tài khoản · Bạn', '계정 소유자 · 나'],
'Account holder': ['Titular de la cuenta', 'صاحب الحساب', '账户持有人', 'アカウント名義人', 'Chủ tài khoản', '계정 소유자'],
'Add someone': ['Agregar a alguien', 'أضف شخصًا', '添加成员', '人を追加', 'Thêm người', '사람 추가'],
/* ── my home ── */
'My home': ['Mi casa', 'منزلي', '我的房屋', 'マイホーム', 'Nhà của tôi', '우리 집'],
'Everything about your home in one place: the materials and colors used, warranties, photos, invoices and service history.': ['Todo sobre su casa en un solo lugar: materiales y colores usados, garantías, fotos, facturas e historial de servicio.', 'كل ما يخص منزلك في مكان واحد: المواد والألوان المستخدمة، الضمانات، الصور، الفواتير وسجل الخدمة.', '房屋的一切集中在一处：所用材料和颜色、保修、照片、发票和服务记录。', '住まいのことをひとまとめに：使った素材と色、保証、写真、請求書、工事の履歴。', 'Mọi thứ về ngôi nhà ở một nơi: vật liệu và màu sắc đã dùng, bảo hành, hình ảnh, hóa đơn và lịch sử dịch vụ.', '집에 관한 모든 것을 한곳에: 사용한 자재와 색상, 보증, 사진, 청구서, 서비스 이력.'],
'Open my home record': ['Abrir el registro de mi casa', 'افتح سجل منزلي', '打开我的房屋档案', '住まいの記録を開く', 'Mở hồ sơ nhà', '주택 기록 열기'],
/* ── refer ── */
/* patch REFTEXT: the one referral card */
'Know someone who needs work done? Put their name and number in here and we will text them for you.': ['¿Conoce a alguien que necesite un trabajo? Ponga aquí su nombre y número y nosotros le enviaremos un mensaje de texto por usted.', 'هل تعرف شخصًا يحتاج إلى أعمال؟ اكتب اسمه ورقمه هنا وسنرسل له رسالة نصية نيابةً عنك.', '认识需要施工的朋友吗？在这里填写对方的姓名和电话，我们会替您发短信给对方。', '工事が必要な方をご存じですか？お名前と電話番号をこちらにご記入ください。私たちが代わりにテキストを送ります。', 'Bạn biết ai cần làm công trình? Hãy điền tên và số điện thoại của họ vào đây, chúng tôi sẽ nhắn tin cho họ giúp bạn.', '공사가 필요한 분을 아시나요? 이름과 전화번호를 여기에 적어 주시면 저희가 대신 문자를 보내 드립니다.'],
'Know someone who needs work done? Put their name and number in here and we will reach out to them.': ['¿Conoce a alguien que necesite un trabajo? Ponga aquí su nombre y número y nosotros nos comunicaremos con esa persona.', 'هل تعرف شخصًا يحتاج إلى أعمال؟ اكتب اسمه ورقمه هنا وسنتواصل معه.', '认识需要施工的朋友吗？在这里填写对方的姓名和电话，我们会联系对方。', '工事が必要な方をご存じですか？お名前と電話番号をこちらにご記入ください。私たちからご連絡します。', 'Bạn biết ai cần làm công trình? Hãy điền tên và số điện thoại của họ vào đây, chúng tôi sẽ liên hệ với họ.', '공사가 필요한 분을 아시나요? 이름과 전화번호를 여기에 적어 주시면 저희가 연락드리겠습니다.'],
'You earn $100 to $1,000 in GrayCo credit when they hire us.': ['Usted gana de $100 a $1,000 en crédito de GrayCo cuando nos contraten.', 'تكسب رصيدًا من GrayCo بقيمة ‎$100 إلى ‎$1,000 عندما يتعاقد معنا.', '对方聘用我们后，您将获得 $100 至 $1,000 的 GrayCo 抵用金。', 'ご契約いただくと、$100～$1,000 分の GrayCo クレジットを差し上げます。', 'Bạn nhận $100 đến $1,000 tín dụng GrayCo khi họ thuê chúng tôi.', '그분이 저희와 계약하면 $100~$1,000의 GrayCo 크레딧을 받으십니다.'],
'Their mobile number': ['Su número de celular', 'رقم هاتفه المحمول', '对方手机号', '携帯電話番号', 'Số di động của họ', '휴대폰 번호'],
'E-mail, address or what they need (optional)': ['Correo, dirección o lo que necesitan (opcional)', 'البريد الإلكتروني أو العنوان أو ما يحتاجه (اختياري)', '邮箱、地址或对方的需求（可选）', 'メール、住所、ご希望の内容（任意）', 'Email, địa chỉ hoặc nhu cầu của họ (không bắt buộc)', '이메일, 주소 또는 필요한 내용 (선택)'],
'Please only add friends who said it is OK for us to text them.': ['Agregue solo a amigos que dijeron que está bien que les enviemos mensajes de texto.', 'يرجى إضافة الأصدقاء الذين وافقوا على أن نرسل لهم رسائل نصية فقط.', '请只填写已同意我们发短信的朋友。', 'テキストを送ってもよいと言ってくれたお友だちだけをご記入ください。', 'Vui lòng chỉ thêm những người bạn đã đồng ý cho chúng tôi nhắn tin.', '저희가 문자를 보내도 된다고 한 친구만 적어 주세요.'],
'Send. GrayCo will text them.': ['Enviar. GrayCo les enviará un mensaje.', 'إرسال. سترسل GrayCo له رسالة نصية.', '发送。GrayCo 会发短信给对方。', '送信する。GrayCo がテキストを送ります。', 'Gửi. GrayCo sẽ nhắn tin cho họ.', '보내기. GrayCo가 문자를 보냅니다.'],
'The text they get:': ['El mensaje que recibirán (en inglés):', 'الرسالة التي ستصله (بالإنجليزية):', '对方会收到的短信（英文）：', '相手に届くテキスト（英語）：', 'Tin nhắn họ nhận được (tiếng Anh):', '받게 되는 문자 (영어):'],
'Text them from my phone instead': ['Mejor les escribo desde mi teléfono', 'سأراسله من هاتفي بدلاً من ذلك', '改用我的手机发短信', '自分の携帯から送る', 'Tôi tự nhắn từ điện thoại của mình', '제 휴대폰으로 직접 보내기'],
'Thank you! We will text {name} once.': ['¡Gracias! Le enviaremos un solo mensaje a {name}.', 'شكرًا لك! سنرسل إلى {name} رسالة نصية واحدة.', '谢谢您！我们会给 {name} 发一条短信。', 'ありがとうございます！{name} さんに一度だけテキストを送ります。', 'Cảm ơn bạn! Chúng tôi sẽ nhắn cho {name} một lần.', '감사합니다! {name} 님께 문자를 한 번 보내겠습니다.'],
'Thank you! We will text {name} once, this morning.': ['¡Gracias! Le enviaremos un solo mensaje a {name} esta mañana.', 'شكرًا لك! سنرسل إلى {name} رسالة نصية واحدة هذا الصباح.', '谢谢您！我们今天上午会给 {name} 发一条短信。', 'ありがとうございます！今朝、{name} さんに一度だけテキストを送ります。', 'Cảm ơn bạn! Chúng tôi sẽ nhắn cho {name} một lần vào sáng nay.', '감사합니다! 오늘 오전에 {name} 님께 문자를 한 번 보내겠습니다.'],
'Thank you! We will text {name} once, tomorrow morning.': ['¡Gracias! Le enviaremos un solo mensaje a {name} mañana por la mañana.', 'شكرًا لك! سنرسل إلى {name} رسالة نصية واحدة صباح الغد.', '谢谢您！我们明天上午会给 {name} 发一条短信。', 'ありがとうございます！明日の朝、{name} さんに一度だけテキストを送ります。', 'Cảm ơn bạn! Chúng tôi sẽ nhắn cho {name} một lần vào sáng mai.', '감사합니다! 내일 오전에 {name} 님께 문자를 한 번 보내겠습니다.'],
'Thank you! We have it from here.': ['¡Gracias! Nosotros nos encargamos.', 'شكرًا لك! سنتولى الأمر من هنا.', '谢谢您！接下来交给我们。', 'ありがとうございます！あとはお任せください。', 'Cảm ơn bạn! Phần còn lại để chúng tôi lo.', '감사합니다! 이제 저희가 맡겠습니다.'],
'Thank you! We will reach out to them.': ['¡Gracias! Nos comunicaremos con esa persona.', 'شكرًا لك! سنتواصل معه.', '谢谢您！我们会联系对方。', 'ありがとうございます！私たちからご連絡します。', 'Cảm ơn bạn! Chúng tôi sẽ liên hệ với họ.', '감사합니다! 저희가 연락드리겠습니다.'],
'Copied. Paste it into a message to your friend.': ['Copiado. Péguelo en un mensaje para su amigo.', 'تم النسخ. الصقه في رسالة إلى صديقك.', '已复制。请粘贴到发给朋友的短信中。', 'コピーしました。お友だちへのメッセージに貼り付けてください。', 'Đã sao chép. Hãy dán vào tin nhắn gửi bạn của bạn.', '복사했습니다. 친구에게 보내는 메시지에 붙여 넣으세요.'],
'Please add your friend’s name.': ['Agregue el nombre de su amigo.', 'يرجى إضافة اسم صديقك.', '请填写朋友的姓名。', 'お友だちのお名前をご記入ください。', 'Vui lòng thêm tên bạn của bạn.', '친구의 이름을 적어 주세요.'],
'Referral program': ['Programa de recomendaciones', 'برنامج الإحالة', '推荐计划', 'ご紹介プログラム', 'Chương trình giới thiệu', '추천 프로그램'],
'You are a member': ['Usted es miembro', 'أنت عضو', '您已是会员', '会員です', 'Bạn là thành viên', '회원이십니다'],
'Credits stack and never expire. Use them on your own GrayCo project, or turn them into a gift code for family.': ['Los créditos se acumulan y nunca vencen. Úselos en su propio proyecto con GrayCo o conviértalos en un código de regalo para su familia.', 'تتراكم الأرصدة ولا تنتهي صلاحيتها. استخدمها في مشروعك مع GrayCo أو حوّلها إلى رمز هدية للعائلة.', '抵用金可累积且永不过期。可用于您自己的 GrayCo 工程，或兑换成送给家人的礼品码。', 'クレジットは貯まり、期限はありません。ご自身の GrayCo の工事に使うか、ご家族へのギフトコードに換えられます。', 'Tín dụng được cộng dồn và không bao giờ hết hạn. Dùng cho công trình GrayCo của bạn hoặc đổi thành mã quà tặng cho gia đình.', '크레딧은 쌓이며 만료되지 않습니다. 본인의 GrayCo 공사에 쓰시거나 가족을 위한 선물 코드로 바꾸실 수 있습니다.'],
'Your GrayCo credit': ['Su crédito de GrayCo', 'رصيدك لدى GrayCo', '您的 GrayCo 抵用金', 'GrayCo クレジット', 'Tín dụng GrayCo của bạn', '내 GrayCo 크레딧'],
'Copy my link': ['Copiar mi enlace', 'انسخ الرابط الخاص بي', '复制我的链接', 'リンクをコピー', 'Sao chép liên kết của tôi', '내 링크 복사'],
'Every client or friend you refer counts. Credits stack and never expire. Use them on your own GrayCo project, or turn them into a gift code.': ['Cada cliente o amigo que recomiende cuenta. Los créditos se acumulan y nunca vencen. Úselos en su propio proyecto con GrayCo o conviértalos en un código de regalo.', 'كل عميل أو صديق ترشّحه يُحتسب. تتراكم الأرصدة ولا تنتهي صلاحيتها. استخدمها في مشروعك مع GrayCo أو حوّلها إلى رمز هدية.', '您推荐的每位客户或朋友都算数。抵用金可累积且永不过期。可用于您自己的 GrayCo 工程，或兑换成礼品码。', 'ご紹介いただいたお客様やお友だちは、すべて対象です。クレジットは貯まり、期限はありません。ご自身の GrayCo の工事に使うか、ギフトコードに換えられます。', 'Mỗi khách hàng hoặc người bạn bạn giới thiệu đều được tính. Tín dụng được cộng dồn và không bao giờ hết hạn. Dùng cho công trình GrayCo của bạn hoặc đổi thành mã quà tặng.', '추천하시는 고객과 친구 모두 인정됩니다. 크레딧은 쌓이며 만료되지 않습니다. 본인의 GrayCo 공사에 쓰시거나 선물 코드로 바꾸실 수 있습니다.'],
'Get my own referral link': ['Obtener mi propio enlace de recomendación', 'احصل على رابط الإحالة الخاص بي', '获取我自己的推荐链接', '自分の紹介リンクを受け取る', 'Lấy liên kết giới thiệu của riêng tôi', '내 추천 링크 받기'],
'Your referral link — anyone who contacts us through it counts as your referral:': ['Su enlace de recomendación: quien nos contacte por medio de él cuenta como su recomendado:', 'رابط الإحالة الخاص بك — كل من يتواصل معنا من خلاله يُحتسب إحالة لك:', '您的推荐链接：通过它联系我们的人都算您的推荐：', 'あなたの紹介リンク：ここからご連絡いただいた方は、あなたのご紹介になります：', 'Liên kết giới thiệu của bạn — ai liên hệ qua liên kết này đều được tính là bạn giới thiệu:', '내 추천 링크 — 이 링크로 연락하신 분은 내 추천으로 인정됩니다:'],
'Your referrals': ['Sus recomendados', 'إحالاتك', '您的推荐', 'ご紹介した方', 'Những người bạn đã giới thiệu', '내가 추천한 분'],
'Your credit history': ['Historial de su crédito', 'سجل رصيدك', '您的抵用金记录', 'クレジットの履歴', 'Lịch sử tín dụng của bạn', '크레딧 내역'],
'Make a gift code': ['Crear un código de regalo', 'أنشئ رمز هدية', '生成礼品码', 'ギフトコードを作る', 'Tạo mã quà tặng', '선물 코드 만들기'],
'Have a GrayCo gift code? Use it on this job': ['¿Tiene un código de regalo de GrayCo? Úselo en este trabajo', 'هل لديك رمز هدية من GrayCo؟ استخدمه في هذا العمل', '有 GrayCo 礼品码吗？用于此工程', 'GrayCo のギフトコードをお持ちですか？この工事に使う', 'Có mã quà tặng GrayCo? Dùng cho công trình này', 'GrayCo 선물 코드가 있으신가요? 이 공사에 사용하기'],
'Refer a friend': ['Recomiende a un amigo', 'رشّح صديقًا', '推荐朋友', 'お友だちを紹介', 'Giới thiệu bạn bè', '친구 소개'],
'Or send us their name': ['O envíenos su nombre', 'أو أرسل لنا اسمه', '或把对方姓名发给我们', 'またはお名前を送る', 'Hoặc gửi tên họ cho chúng tôi', '또는 이름을 보내 주세요'],
"Your friend's name": ['Nombre de su amigo', 'اسم صديقك', '朋友的姓名', 'お友だちのお名前', 'Tên người bạn', '친구 이름'],
'Their phone': ['Su teléfono', 'هاتفه', '对方电话', '電話番号', 'Số điện thoại của họ', '친구 전화번호'],
'Their e-mail (optional)': ['Su correo (opcional)', 'بريده الإلكتروني (اختياري)', '对方邮箱（可选）', 'メール（任意）', 'Email của họ (không bắt buộc)', '친구 이메일(선택)'],
'Their e-mail': ['Su correo', 'بريده الإلكتروني', '对方邮箱', 'メール', 'Email của họ', '친구 이메일'],
'Their address (optional)': ['Su dirección (opcional)', 'عنوانه (اختياري)', '对方地址（可选）', '住所（任意）', 'Địa chỉ của họ (không bắt buộc)', '친구 주소(선택)'],
'Their address': ['Su dirección', 'عنوانه', '对方地址', '住所', 'Địa chỉ của họ', '친구 주소'],
'What do they need? (optional)': ['¿Qué necesitan? (opcional)', 'ماذا يحتاج؟ (اختياري)', '对方需要什么？（可选）', 'ご希望の工事は？（任意）', 'Họ cần gì? (không bắt buộc)', '필요한 공사는? (선택)'],
'What do they need': ['Qué necesitan', 'ماذا يحتاج', '对方需要什么', 'ご希望の工事', 'Họ cần gì', '필요한 공사'],
'Send to {name}': ['Enviar a {name}', 'أرسل إلى {name}', '发送给 {name}', '{name} に送る', 'Gửi cho {name}', '{name}에게 보내기'],
'Call {name}': ['Llamar a {name}', 'اتصل بـ {name}', '致电 {name}', '{name} に電話', 'Gọi {name}', '{name}에게 전화'],
'Know someone who needs a roof, a remodel or storm repairs? Contact your Project Manager about our referral program — {name}.': ['¿Conoce a alguien que necesite un techo, una remodelación o reparaciones por tormenta? Hable con su gerente de proyecto sobre nuestro programa de recomendaciones — {name}.', 'هل تعرف شخصًا يحتاج سقفًا أو تجديدًا أو إصلاحات بعد عاصفة؟ تواصل مع مدير مشروعك بشأن برنامج الترشيح — {name}.', '认识需要换屋顶、装修或风暴维修的人吗？请联系项目经理了解推荐计划——{name}。', '屋根・リフォーム・台風被害の修理が必要な方をご存じですか？紹介制度については担当者へ — {name}。', 'Biết ai cần làm mái, sửa nhà hoặc sửa chữa sau bão? Liên hệ quản lý dự án về chương trình giới thiệu — {name}.', '지붕, 리모델링, 폭풍 피해 수리가 필요한 분을 아시나요? 소개 프로그램은 프로젝트 매니저에게 문의하세요 — {name}.'],
/* ── need something ── */
'Need something?': ['¿Necesita algo?', 'هل تحتاج شيئًا؟', '需要什么吗？', '何かご用ですか？', 'Bạn cần gì?', '필요한 것이 있으신가요?'],
'Request a change': ['Pedir un cambio', 'اطلب تغييرًا', '申请变更', '変更を依頼', 'Yêu cầu thay đổi', '변경 요청'],
'Request a new project': ['Pedir un proyecto nuevo', 'اطلب مشروعًا جديدًا', '申请新项目', '新しい工事を依頼', 'Yêu cầu dự án mới', '새 공사 요청'],
'My requests': ['Mis solicitudes', 'طلباتي', '我的申请', '依頼一覧', 'Yêu cầu của tôi', '내 요청'],
'Nothing yet. Ask for a change on this job, or for new work at any of your properties.': ['Nada todavía. Pida un cambio en este trabajo, o trabajo nuevo en cualquiera de sus propiedades.', 'لا شيء بعد. اطلب تغييرًا في هذا المشروع، أو عملًا جديدًا في أي من عقاراتك.', '还没有。可以为这个工程申请变更，或为您的任何房产申请新工程。', 'まだありません。この工事の変更や、お持ちの物件の新しい工事を依頼できます。', 'Chưa có. Hãy yêu cầu thay đổi công trình này, hoặc công việc mới ở bất kỳ bất động sản nào của bạn.', '아직 없습니다. 이 공사의 변경이나 다른 부동산의 새 공사를 요청하세요.'],
/* ── photos ── */
'GrayCo Photos of your job': ['Fotos GrayCo de su trabajo', 'صور GrayCo لمشروعك', 'GrayCo 拍摄的工程照片', 'GrayCo が撮った工事写真', 'Hình GrayCo chụp công trình', 'GrayCo가 찍은 공사 사진'],
'Add photos': ['Agregar fotos', 'أضف صورًا', '添加照片', '写真を追加', 'Thêm hình', '사진 추가'],
"From your phone's camera or photo library — several at once.": ['Desde la cámara o la galería de su teléfono — varias a la vez.', 'من كاميرا هاتفك أو معرض الصور — عدة صور دفعة واحدة.', '从手机相机或相册选取——可一次多张。', 'スマホのカメラや写真から — まとめて選べます。', 'Từ máy ảnh hoặc thư viện ảnh của điện thoại — nhiều hình cùng lúc.', '휴대폰 카메라나 사진 보관함에서 — 여러 장을 한 번에.'],
'{n} photos': ['{n} fotos', '{n} صور', '{n} 张照片', '写真 {n} 枚', '{n} hình', '사진 {n}장'],
'1 photo': ['1 foto', 'صورة واحدة', '1 张照片', '写真 1 枚', '1 hình', '사진 1장'],
'newest first': ['las más nuevas primero', 'الأحدث أولًا', '最新在前', '新しい順', 'mới nhất trước', '최신순'],
'tap one to see it big': ['toque una para verla grande', 'اضغط على صورة لتكبيرها', '点按可查看大图', 'タップで大きく表示', 'chạm để xem lớn', '탭하면 크게 보기'],
'No photos yet — they show up here as soon as your GrayCo team takes them.': ['Todavía no hay fotos — aparecen aquí en cuanto su equipo GrayCo las tome.', 'لا توجد صور بعد — ستظهر هنا فور التقاطها من فريق GrayCo.', '还没有照片——GrayCo 团队一拍摄就会显示在这里。', 'まだ写真はありません — GrayCo のチームが撮影するとここに表示されます。', 'Chưa có hình — sẽ hiện ở đây ngay khi đội GrayCo chụp.', '아직 사진이 없습니다 — GrayCo 팀이 촬영하면 바로 여기에 표시됩니다.'],
'Open photo': ['Abrir foto', 'افتح الصورة', '打开照片', '写真を開く', 'Mở hình', '사진 열기'],
'Before': ['Antes', 'قبل', '施工前', '施工前', 'Trước', '시공 전'],
'During': ['Durante', 'أثناء', '施工中', '施工中', 'Trong khi', '시공 중'],
'After': ['Después', 'بعد', '施工后', '施工後', 'Sau', '시공 후'],
'Damage': ['Daño', 'الضرر', '损坏', '損傷', 'Hư hại', '손상'],
'Tear-off': ['Retiro', 'الإزالة', '拆除旧层', '撤去', 'Tháo dỡ', '철거'],
'Finished': ['Terminado', 'مكتمل', '完工', '完成', 'Hoàn thiện', '완공'],
/* ── documents ── */
'Documents & proposals': ['Documentos y propuestas', 'المستندات والعروض', '文件与提案', '書類と提案書', 'Tài liệu và đề xuất', '문서 및 제안서'],
'Proposals made in Google Docs or in our system show up here by themselves.': ['Las propuestas hechas en Google Docs o en nuestro sistema aparecen aquí solas.', 'تظهر هنا تلقائيًا العروض المُعدّة في Google Docs أو في نظامنا.', '在 Google 文档或我们系统中制作的提案会自动显示在这里。', 'Google ドキュメントや当社システムで作った提案書は、ここに自動で表示されます。', 'Đề xuất làm trên Google Docs hoặc hệ thống của chúng tôi sẽ tự hiện ở đây.', 'Google 문서나 저희 시스템에서 만든 제안서는 여기에 자동으로 표시됩니다.'],
'Needs your signature ({n})': ['Necesita su firma ({n})', 'بحاجة إلى توقيعك ({n})', '需要您签署（{n}）', '署名が必要（{n}）', 'Cần chữ ký của bạn ({n})', '서명 필요 ({n})'],
'Already signed ({n})': ['Ya firmados ({n})', 'موقّعة بالفعل ({n})', '已签署（{n}）', '署名済み（{n}）', 'Đã ký ({n})', '서명 완료 ({n})'],
'Signed {d}': ['Firmado {d}', 'وُقّع في {d}', '{d} 已签署', '{d} 署名済み', 'Đã ký {d}', '{d} 서명'],
'{name} — ✅ Signed {d}': ['{name} — ✅ Firmado {d}', '{name} — ✅ وُقّع في {d}', '{name} — ✅ {d} 已签署', '{name} — ✅ {d} 署名済み', '{name} — ✅ Đã ký {d}', '{name} — ✅ {d} 서명'],
'Contracts & agreements': ['Contratos y acuerdos', 'العقود والاتفاقيات', '合同与协议', '契約書・合意書', 'Hợp đồng và thỏa thuận', '계약서 및 합의서'],
'Change orders': ['Órdenes de cambio', 'أوامر التغيير', '变更单', '変更注文書', 'Lệnh thay đổi', '변경 주문서'],
'Warranties & closeout': ['Garantías y cierre', 'الضمانات والتسليم النهائي', '保修与竣工', '保証・完了書類', 'Bảo hành và nghiệm thu', '보증 및 준공 서류'],
'Estimates & proposals': ['Presupuestos y propuestas', 'عروض الأسعار والعروض', '报价与提案', '見積書・提案書', 'Báo giá và đề xuất', '견적서 및 제안서'],
'Invoices & receipts': ['Facturas y recibos', 'الفواتير والإيصالات', '发票与收据', '請求書・領収書', 'Hóa đơn và biên lai', '청구서 및 영수증'],
'Photos & reports': ['Fotos e informes', 'الصور والتقارير', '照片与报告', '写真・報告書', 'Hình ảnh và báo cáo', '사진 및 보고서'],
'Insurance': ['Seguro', 'التأمين', '保险', '保険', 'Bảo hiểm', '보험'],
'Permits & inspections': ['Permisos e inspecciones', 'التصاريح والتفتيش', '许可证与检查', '許可・検査', 'Giấy phép và kiểm tra', '허가 및 검사'],
'Your estimate is above. Other papers — contracts, change orders, warranties — will appear here.': ['Su presupuesto está arriba. Otros documentos (contratos, órdenes de cambio, garantías) aparecerán aquí.', 'عرض السعر في الأعلى. ستظهر هنا المستندات الأخرى — العقود وأوامر التغيير والضمانات.', '您的报价在上方。其他文件——合同、变更单、保修——会显示在这里。', '見積書は上にあります。契約書・変更注文書・保証書などはここに表示されます。', 'Báo giá ở phía trên. Giấy tờ khác — hợp đồng, lệnh thay đổi, bảo hành — sẽ hiện ở đây.', '견적서는 위에 있습니다. 계약서, 변경 주문서, 보증서 등 다른 서류는 여기에 표시됩니다.'],
'Nothing here yet — your proposal and papers will appear here.': ['Todavía no hay nada — su propuesta y documentos aparecerán aquí.', 'لا شيء هنا بعد — سيظهر عرضك ومستنداتك هنا.', '这里还没有内容——您的提案和文件会显示在这里。', 'まだ何もありません — 提案書や書類はここに表示されます。', 'Chưa có gì — đề xuất và giấy tờ sẽ hiện ở đây.', '아직 없습니다 — 제안서와 서류가 여기에 표시됩니다.'],
/* ── payments ── */
'Change orders to review ({n})': ['Órdenes de cambio por revisar ({n})', 'أوامر تغيير للمراجعة ({n})', '待审阅的变更单（{n}）', '確認待ちの変更注文書（{n}）', 'Lệnh thay đổi cần xem ({n})', '검토할 변경 주문서 ({n})'],
'change to your contract {amt}': ['cambio a su contrato {amt}', 'تغيير على عقدك {amt}', '合同金额变更 {amt}', '契約金額の変更 {amt}', 'thay đổi hợp đồng {amt}', '계약 금액 변경 {amt}'],
'Review & sign': ['Revisar y firmar', 'راجِع ووقّع', '审阅并签署', '確認して署名', 'Xem và ký', '검토 및 서명'],
'Read it, then sign with your name — or tell your Project Manager why not. Your contract total updates when you sign.': ['Léala y luego firme con su nombre — o dígale a su gerente de proyecto por qué no. El total de su contrato se actualiza al firmar.', 'اقرأه ثم وقّع باسمك — أو أخبر مدير مشروعك بالسبب إن لم توقّع. يتحدّث إجمالي عقدك عند التوقيع.', '阅读后用您的姓名签署——或告诉项目经理不签的原因。签署后合同总额会更新。', '内容を読んでお名前で署名してください — 署名しない場合は理由を担当者へ。署名すると契約総額が更新されます。', 'Đọc rồi ký bằng tên của bạn — hoặc cho quản lý dự án biết lý do không ký. Tổng hợp đồng sẽ cập nhật khi bạn ký.', '읽은 후 이름으로 서명하세요 — 또는 서명하지 않는 이유를 프로젝트 매니저에게 알려 주세요. 서명하면 계약 총액이 갱신됩니다.'],
'Invoices & payments': ['Facturas y pagos', 'الفواتير والمدفوعات', '发票与付款', '請求書とお支払い', 'Hóa đơn và thanh toán', '청구서 및 결제'],
'Contract': ['Contrato', 'العقد', '合同', '契約', 'Hợp đồng', '계약'],
'Paid so far': ['Pagado hasta ahora', 'المدفوع حتى الآن', '已付金额', 'これまでのお支払い', 'Đã trả đến nay', '지금까지 결제액'],
'Balance due now': ['Saldo a pagar ahora', 'الرصيد المستحق الآن', '当前应付余额', '現在のお支払い残高', 'Số dư cần trả', '현재 결제할 잔액'],
'Paid so far and Balance due now come from {n} invoices (paid + unpaid).': ['Pagado hasta ahora y Saldo a pagar ahora vienen de {n} facturas (pagadas + sin pagar).', 'المدفوع حتى الآن والرصيد المستحق محسوبان من {n} فواتير (مدفوعة وغير مدفوعة).', '“已付金额”和“当前应付余额”来自 {n} 张发票（已付 + 未付）。', '「これまでのお支払い」と「お支払い残高」は請求書 {n} 件（支払済み＋未払い）から計算しています。', 'Đã trả và Số dư cần trả tính từ {n} hóa đơn (đã trả + chưa trả).', '결제액과 잔액은 청구서 {n}건(결제 + 미결제)에서 계산됩니다.'],
'Show them': ['Mostrarlas', 'اعرضها', '显示', '表示する', 'Hiện ra', '보기'],
'Hide them': ['Ocultarlas', 'أخفِها', '隐藏', '隠す', 'Ẩn đi', '숨기기'],
'paid': ['pagada', 'مدفوعة', '已付', '支払済み', 'đã trả', '결제됨'],
'{amt} due': ['{amt} a pagar', '{amt} مستحق', '应付 {amt}', '{amt} 未払い', 'cần trả {amt}', '{amt} 결제 예정'],
'How to pay': ['Cómo pagar', 'طريقة الدفع', '付款方式', 'お支払い方法', 'Cách thanh toán', '결제 방법'],
'Pay by': ['Pague con', 'ادفع عن طريق', '付款方式：', 'お支払い方法：', 'Thanh toán bằng', '결제 수단:'],
'check': ['cheque', 'شيك', '支票', '小切手', 'séc', '수표'],
'made out to GrayCo Construction Services, or': ['a nombre de GrayCo Construction Services, o', 'باسم GrayCo Construction Services، أو', '收款人为 GrayCo Construction Services，或', '宛名は GrayCo Construction Services、または', 'ghi tên GrayCo Construction Services, hoặc', '수취인 GrayCo Construction Services, 또는'],
'cash': ['efectivo', 'نقدًا', '现金', '現金', 'tiền mặt', '현금'],
'— hand it to your Project Manager ({name}), or': ['— entrégueselo a su gerente de proyecto ({name}), o', '— سلّمه إلى مدير مشروعك ({name})، أو', '——交给您的项目经理（{name}），或', '— 担当者（{name}）にお渡しいただく、または', '— đưa cho quản lý dự án ({name}), hoặc', '— 프로젝트 매니저({name})에게 전달, 또는'],
'direct deposit': ['depósito directo', 'إيداع مباشر', '直接转账', '銀行振込', 'chuyển khoản trực tiếp', '계좌 이체'],
'(call {name} or e-mail {name2} for our bank details). Every payment shows on your': ['(llame al {name} o escriba a {name2} para nuestros datos bancarios). Cada pago aparece en su', '(اتصل على {name} أو راسل {name2} لمعرفة بياناتنا البنكية). يظهر كل دفع في', '（银行信息请致电 {name} 或发邮件至 {name2}）。每笔付款都会显示在您的', '（振込先は {name} へお電話、または {name2} へメールでお問い合わせください）。お支払いはすべて', '(gọi {name} hoặc email {name2} để biết thông tin ngân hàng). Mọi khoản thanh toán đều hiện trên', '(계좌 정보는 {name}로 전화하거나 {name2}로 이메일). 모든 결제는'],
'final invoice': ['factura final', 'الفاتورة النهائية', '最终发票', '最終請求書', 'hóa đơn cuối', '최종 청구서'],
'We do not take credit cards yet.': ['Todavía no aceptamos tarjetas de crédito.', 'لا نقبل بطاقات الائتمان بعد.', '我们暂不接受信用卡。', 'クレジットカードはまだご利用いただけません。', 'Chúng tôi chưa nhận thẻ tín dụng.', '아직 신용카드는 받지 않습니다.'],
'We accept credit cards.': ['Aceptamos tarjetas de crédito.', 'نقبل بطاقات الائتمان.', '我们接受信用卡。', 'クレジットカードがご利用いただけます。', 'Chúng tôi nhận thẻ tín dụng.', '신용카드를 받습니다.'],
'Pay by credit card': ['Pagar con tarjeta de crédito', 'ادفع ببطاقة الائتمان', '用信用卡付款', 'クレジットカードで支払う', 'Thanh toán bằng thẻ tín dụng', '신용카드로 결제'],
'Pay now': ['Pagar ahora', 'ادفع الآن', '立即付款', '今すぐ支払う', 'Thanh toán ngay', '지금 결제'],
'Pay online:': ['Pago en línea:', 'الدفع عبر الإنترنت:', '在线付款：', 'オンライン支払い：', 'Thanh toán trực tuyến:', '온라인 결제:'],
"Emailed to you and posted here as soon as the job is done. If it isn't paid yet, we send a friendly reminder every 15 days.": ['Se la enviamos por correo y la publicamos aquí en cuanto se termina el trabajo. Si aún no está pagada, le enviamos un recordatorio amable cada 15 días.', 'نرسلها إليك بالبريد وننشرها هنا فور انتهاء العمل. إن لم تُدفع بعد، نرسل تذكيرًا لطيفًا كل 15 يومًا.', '工程完工后会通过邮件发给您并发布在这里。如尚未付款，我们每 15 天会友好提醒一次。', '工事が終わり次第メールでお送りし、ここにも掲載します。未払いの場合は15日ごとにお知らせをお送りします。', 'Gửi email cho bạn và đăng ở đây ngay khi xong việc. Nếu chưa thanh toán, chúng tôi gửi lời nhắc nhẹ nhàng mỗi 15 ngày.', '공사가 끝나는 대로 이메일로 보내고 여기에도 올립니다. 아직 미결제라면 15일마다 안내를 보내 드립니다.'],
'Questions about this invoice?': ['¿Preguntas sobre esta factura?', 'لديك أسئلة عن هذه الفاتورة؟', '对这张发票有疑问？', 'この請求書についてのご質問は？', 'Có thắc mắc về hóa đơn này?', '이 청구서에 대해 궁금하신가요?'],
'Approved change orders': ['Órdenes de cambio aprobadas', 'أوامر التغيير المعتمدة', '已批准的变更单', '承認済みの変更注文書', 'Lệnh thay đổi đã duyệt', '승인된 변경 주문서'],
'Invoice #{name}': ['Factura #{name}', 'فاتورة رقم {name}', '发票 #{name}', '請求書 #{name}', 'Hóa đơn #{name}', '청구서 #{name}'],
'Invoice {name}': ['Factura {name}', 'فاتورة {name}', '发票 {name}', '請求書 {name}', 'Hóa đơn {name}', '청구서 {name}'],
'Invoice': ['Factura', 'فاتورة', '发票', '請求書', 'Hóa đơn', '청구서'],
'Paid': ['Pagada', 'مدفوعة', '已付', '支払済み', 'Đã trả', '결제 완료'],
'Unpaid': ['Sin pagar', 'غير مدفوعة', '未付', '未払い', 'Chưa trả', '미결제'],
'due {d}': ['vence {d}', 'تستحق في {d}', '{d} 到期', '期日 {d}', 'hạn {d}', '{d} 만기'],
'Due {d}': ['Vence {d}', 'تستحق في {d}', '{d} 到期', '期日 {d}', 'Hạn {d}', '{d} 만기'],
'Overdue {amt}': ['Vencida {amt}', 'متأخرة {amt}', '逾期 {amt}', '期限超過 {amt}', 'Quá hạn {amt}', '연체 {amt}'],
'Overdue': ['Vencida', 'متأخرة', '逾期', '期限超過', 'Quá hạn', '연체'],
'Due now {amt}': ['A pagar ahora {amt}', 'مستحقة الآن {amt}', '现在应付 {amt}', '今お支払い {amt}', 'Cần trả ngay {amt}', '지금 결제 {amt}'],
'View invoice': ['Ver factura', 'عرض الفاتورة', '查看发票', '請求書を見る', 'Xem hóa đơn', '청구서 보기'],
'Download PDF': ['Descargar PDF', 'تنزيل PDF', '下载 PDF', 'PDF をダウンロード', 'Tải PDF', 'PDF 다운로드'],
'Pay by check or call us at {name}.': ['Pague con cheque o llámenos al {name}.', 'ادفع بشيك أو اتصل بنا على {name}.', '请用支票付款或致电 {name}。', '小切手でお支払いいただくか、{name} へお電話ください。', 'Thanh toán bằng séc hoặc gọi {name}.', '수표로 결제하시거나 {name}로 전화하세요.'],
'Make checks payable to:': ['Haga los cheques a nombre de:', 'حرّر الشيكات باسم:', '支票收款人：', '小切手の宛名：', 'Ghi séc cho:', '수표 수취인:'],
'Mail to:': ['Envíelo por correo a:', 'أرسله بالبريد إلى:', '邮寄至：', '郵送先：', 'Gửi thư đến:', '우편 주소:'],
'Write invoice #{name} on the memo line.': ['Escriba la factura #{name} en la línea de concepto.', 'اكتب رقم الفاتورة {name} في سطر الملاحظة.', '请在备注栏写上发票号 #{name}。', 'メモ欄に請求書番号 #{name} をご記入ください。', 'Ghi hóa đơn #{name} ở dòng ghi chú.', '메모란에 청구서 번호 #{name}을 적어 주세요.'],
'I mailed a check': ['Envié un cheque por correo', 'أرسلت شيكًا بالبريد', '我已寄出支票', '小切手を郵送しました', 'Tôi đã gửi séc', '수표를 우편으로 보냈습니다'],
'Amount ($)': ['Monto ($)', 'المبلغ ($)', '金额（美元）', '金額（ドル）', 'Số tiền ($)', '금액($)'],
'Day mailed': ['Día de envío', 'تاريخ الإرسال', '寄出日期', '郵送した日', 'Ngày gửi', '보낸 날짜'],
'Check number (optional)': ['Número de cheque (opcional)', 'رقم الشيك (اختياري)', '支票号码（可选）', '小切手番号（任意）', 'Số séc (không bắt buộc)', '수표 번호(선택)'],
'Send to GrayCo': ['Enviar a GrayCo', 'أرسل إلى GrayCo', '发送给 GrayCo', 'GrayCo に送る', 'Gửi cho GrayCo', 'GrayCo에 보내기'],
'Payment history': ['Historial de pagos', 'سجل المدفوعات', '付款记录', 'お支払い履歴', 'Lịch sử thanh toán', '결제 내역'],
'Check': ['Cheque', 'شيك', '支票', '小切手', 'Séc', '수표'],
'Cash': ['Efectivo', 'نقدًا', '现金', '現金', 'Tiền mặt', '현금'],
'Card': ['Tarjeta', 'بطاقة', '银行卡', 'カード', 'Thẻ', '카드'],
'Deposit': ['Depósito', 'دفعة مقدمة', '定金', '着手金', 'Tiền đặt cọc', '계약금'],
'Progress draw': ['Pago por avance', 'دفعة حسب التقدم', '进度款', '中間金', 'Thanh toán theo tiến độ', '중도금'],
'Final': ['Final', 'نهائية', '尾款', '最終', 'Cuối', '최종'],
'Paid {amt}': ['Pagado {amt}', 'مدفوع {amt}', '已付 {amt}', '支払済み {amt}', 'Đã trả {amt}', '결제 {amt}'],
'Paid online {amt}': ['Pagado en línea {amt}', 'مدفوع عبر الإنترنت {amt}', '在线已付 {amt}', 'オンラインで支払済み {amt}', 'Đã trả trực tuyến {amt}', '온라인 결제 {amt}'],
'Thanks — GrayCo will match your check when it arrives.': ['Gracias — GrayCo registrará su cheque cuando llegue.', 'شكرًا — ستطابق GrayCo شيكك عند وصوله.', '谢谢——支票到达后 GrayCo 会核对入账。', 'ありがとうございます。小切手が届き次第 GrayCo で確認します。', 'Cảm ơn — GrayCo sẽ đối chiếu séc khi nhận được.', '감사합니다 — 수표가 도착하면 GrayCo가 확인합니다.'],
/* ── messages ── */
'Write a message to your GrayCo team': ['Escriba un mensaje a su equipo de GrayCo', 'اكتب رسالة إلى فريقك في GrayCo', '给您的 GrayCo 团队写消息', 'GrayCo のチームへメッセージを書く', 'Viết tin nhắn cho đội GrayCo', 'GrayCo 팀에게 메시지 쓰기'],
/* the insurance customer's and the commercial customer's own words (claim steps, what you owe, pay applications): they stayed English in every other language */
'Claim number': ['Número de reclamo', 'رقم المطالبة', '理赔编号', '請求番号', 'Số hồ sơ bồi thường', '청구 번호'],
'Date of loss': ['Fecha del daño', 'تاريخ الضرر', '损失日期', '損害発生日', 'Ngày xảy ra thiệt hại', '피해 발생일'],
'Adjuster': ['Ajustador', 'مُقيّم الأضرار', '理赔员', 'アジャスター（損害査定人）', 'Giám định viên', '손해사정인'],
'Now: {x}': ['Ahora: {x}', 'الآن: {x}', '目前：{x}', '現在：{x}', 'Hiện tại: {x}', '현재: {x}'],
'{x} — done': ['{x} — listo', '{x} — تم', '{x} — 已完成', '{x} — 完了', '{x} — xong', '{x} — 완료'],
'You are here': ['Usted está aquí', 'أنت هنا', '您在这一步', '現在ここです', 'Bạn đang ở bước này', '현재 단계'],
'What you do': ['Lo que hace usted', 'ما عليك فعله', '您需要做的', 'お客様にしていただくこと', 'Việc của bạn', '고객님이 하실 일'],
'What GrayCo does': ['Lo que hace GrayCo', 'ما تقوم به GrayCo', 'GrayCo 做的', 'GrayCo が行うこと', 'Việc của GrayCo', 'GrayCo가 하는 일'],
'Step by step': ['Paso a paso', 'خطوة بخطوة', '步骤', '手順', 'Từng bước', '단계별 안내'],
'Questions & answers': ['Preguntas y respuestas', 'أسئلة وأجوبة', '问与答', 'よくある質問', 'Hỏi và đáp', '질문과 답변'],
'Ask us a question': ['Háganos una pregunta', 'اسألنا سؤالًا', '向我们提问', '質問する', 'Đặt câu hỏi cho chúng tôi', '질문하기'],
'Claim filed': ['Reclamo presentado', 'تم تقديم المطالبة', '已报案', '請求済み', 'Đã nộp hồ sơ', '청구 접수'],
'Adjuster inspection scheduled': ['Inspección del ajustador programada', 'تحدد موعد معاينة مُقيّم الأضرار', '理赔员查勘已预约', 'アジャスターの調査日が決定', 'Đã hẹn ngày giám định', '손해사정 점검 예약'],
'Inspection done': ['Inspección hecha', 'تمت المعاينة', '查勘完成', '調査完了', 'Đã giám định xong', '점검 완료'],
'Estimate / scope received': ['Presupuesto / alcance recibido', 'تم استلام التقدير / نطاق العمل', '已收到估价/工程范围', '見積・工事範囲を受領', 'Đã nhận dự toán / phạm vi công việc', '견적/작업 범위 수령'],
'Supplement (if needed)': ['Suplemento (si hace falta)', 'ملحق (إن لزم)', '补充申请（如需要）', '追加申請（必要な場合）', 'Bổ sung (nếu cần)', '추가 청구(필요 시)'],
'Work scheduled': ['Trabajo programado', 'تمت جدولة العمل', '施工已安排', '工事日程が決定', 'Đã lên lịch thi công', '작업 일정 확정'],
'Work complete': ['Trabajo terminado', 'اكتمل العمل', '施工完成', '工事完了', 'Thi công xong', '작업 완료'],
'Final paperwork / depreciation released': ['Papeles finales / depreciación liberada', 'الأوراق النهائية / صرف قيمة الاستهلاك', '最终文件/折旧款已发放', '最終書類・減価分の支払い', 'Giấy tờ cuối / đã trả phần khấu hao', '최종 서류/감가상각분 지급'],
'Clear the work area and tell us about pets, parking and anything else we should know. Your deductible is yours to pay — it is part of your job price and due when your contract says.': ['Despeje el área de trabajo y avísenos de mascotas, estacionamiento y cualquier otra cosa. El deducible lo paga usted: es parte del precio de su trabajo y se paga cuando lo dice su contrato.', 'أخلِ منطقة العمل وأخبرنا عن الحيوانات الأليفة ومواقف السيارات وأي أمر آخر. مبلغ التحمّل تدفعه أنت، فهو جزء من سعر عملك ويُستحق في الموعد المذكور في عقدك.', '请清空施工区域，并告诉我们宠物、停车等情况。免赔额由您支付——它是工程价格的一部分，按合同约定的时间付款。', '作業場所を片付け、ペットや駐車などについてお知らせください。免責金額はお客様のご負担です。工事代金の一部で、契約書の期日にお支払いください。', 'Hãy dọn khu vực thi công và cho chúng tôi biết về thú nuôi, chỗ đậu xe và những điều cần lưu ý. Phần khấu trừ do bạn trả; đó là một phần giá công trình và đến hạn theo hợp đồng.', '작업 공간을 비워 주시고 반려동물, 주차 등 알려 주실 사항을 말씀해 주세요. 자기부담금은 고객님이 내시는 금액으로, 공사비의 일부이며 계약서에 적힌 때에 납부합니다.'],
'We order materials, set your start date, and post updates and photos here.': ['Pedimos los materiales, fijamos la fecha de inicio y publicamos aquí avances y fotos.', 'نطلب المواد ونحدد تاريخ البدء وننشر المستجدات والصور هنا.', '我们订购材料、确定开工日期，并在此发布进展和照片。', '材料を手配し、着工日を決め、進み具合と写真をここに掲載します。', 'Chúng tôi đặt vật liệu, chốt ngày bắt đầu và đăng tiến độ, hình ảnh tại đây.', '자재를 주문하고 시작일을 정하며 진행 상황과 사진을 여기에 올립니다.'],
'How an insurance claim usually goes, what you do at each step, and what GrayCo does. Your insurance company makes every decision about your claim and your coverage.': ['Cómo suele avanzar un reclamo, qué hace usted en cada paso y qué hace GrayCo. Su compañía de seguros toma todas las decisiones sobre su reclamo y su cobertura.', 'كيف تسير مطالبة التأمين عادةً، وما الذي تفعله أنت في كل خطوة، وما الذي تفعله GrayCo. شركة التأمين هي التي تتخذ كل القرارات بشأن مطالبتك وتغطيتك.', '保险理赔的一般流程、每一步您需要做什么、GrayCo 做什么。有关理赔和承保的所有决定均由您的保险公司作出。', '保険請求の一般的な流れと、各段階でお客様と GrayCo が行うことです。請求と補償に関する決定はすべて保険会社が行います。', 'Quy trình bồi thường thường diễn ra thế nào, bạn làm gì ở từng bước và GrayCo làm gì. Mọi quyết định về hồ sơ và quyền lợi bảo hiểm do công ty bảo hiểm của bạn đưa ra.', '보험 청구의 일반적인 진행 순서와 단계별로 고객님과 GrayCo가 하는 일입니다. 청구와 보장에 관한 모든 결정은 보험회사가 내립니다.'],
'Where the work stands': ['Cómo va el trabajo', 'أين وصل العمل', '工程进度', '工事の進み具合', 'Công việc đến đâu', '작업 진행 상황'],
'Your claim and the work, step by step.': ['Su reclamo y el trabajo, paso a paso.', 'مطالبتك والعمل، خطوة بخطوة.', '理赔和施工，逐步说明。', '保険請求と工事を順を追って。', 'Hồ sơ bồi thường và công việc, từng bước.', '보험 청구와 공사를 단계별로.'],
'Before, during and after — the ones your adjuster needs too.': ['Antes, durante y después: también las que necesita su ajustador.', 'قبل العمل وأثناءه وبعده، ومنها ما يحتاجه مُقيّم الأضرار.', '施工前、中、后——包括理赔员需要的照片。', '工事前・工事中・工事後。アジャスターに必要な写真も。', 'Trước, trong và sau khi làm, kể cả ảnh giám định viên cần.', '작업 전·중·후 사진 — 손해사정인에게 필요한 사진도 포함.'],
'Scope and claim documents': ['Alcance y documentos del reclamo', 'نطاق العمل ومستندات المطالبة', '工程范围和理赔文件', '工事範囲と請求書類', 'Phạm vi công việc và giấy tờ bồi thường', '작업 범위와 청구 서류'],
'Reports, the scope and the papers for your claim, kept together.': ['Informes, el alcance y los papeles de su reclamo, todo junto.', 'التقارير ونطاق العمل وأوراق مطالبتك في مكان واحد.', '报告、工程范围和理赔文件，集中保存。', '報告書・工事範囲・請求書類をまとめて保管。', 'Báo cáo, phạm vi công việc và giấy tờ hồ sơ, để chung một chỗ.', '보고서, 작업 범위, 청구 서류를 한곳에.'],
'Approve and sign': ['Aprobar y firmar', 'الموافقة والتوقيع', '批准并签署', '承認と署名', 'Duyệt và ký', '승인 및 서명'],
'Estimates, contract and change orders — online.': ['Presupuestos, contrato y órdenes de cambio, en línea.', 'التقديرات والعقد وأوامر التغيير عبر الإنترنت.', '估价、合同和变更单——在线办理。', '見積・契約書・変更注文書をオンラインで。', 'Báo giá, hợp đồng và lệnh thay đổi, ngay trên mạng.', '견적, 계약서, 변경 주문서를 온라인으로.'],
'Working with your insurance company': ['Trabajamos con su compañía de seguros', 'العمل مع شركة التأمين', '与您的保险公司合作', '保険会社とのやり取り', 'Làm việc với công ty bảo hiểm của bạn', '보험회사와의 협력'],
'We are sorry you are dealing with this — and glad you called GrayCo. Follow the work and your claim paperwork here.': ['Lamentamos que esté pasando por esto y nos alegra que llamara a GrayCo. Siga aquí el trabajo y los papeles de su reclamo.', 'يؤسفنا ما تمرّ به، ويسعدنا أنك اتصلت بـ GrayCo. تابع هنا العمل وأوراق مطالبتك.', '很遗憾您遇到这样的事，也很高兴您联系了 GrayCo。您可以在这里跟进施工和理赔文件。', 'このたびは大変でしたね。GrayCo へご連絡いただきありがとうございます。工事と請求書類をここで確認できます。', 'Chúng tôi rất tiếc về sự cố và mừng vì bạn đã gọi GrayCo. Theo dõi công việc và giấy tờ bồi thường tại đây.', '이런 일을 겪으셔서 안타깝습니다. GrayCo를 찾아 주셔서 감사합니다. 공사와 청구 서류를 여기에서 확인하세요.'],
'Your insurance papers': ['Sus papeles del seguro', 'أوراق التأمين الخاصة بك', '您的保险文件', '保険の書類', 'Giấy tờ bảo hiểm của bạn', '보험 서류'],
'Estimates, supplements, signed papers and reports for your claim. New papers show up here by themselves.': ['Presupuestos, suplementos, papeles firmados e informes de su reclamo. Los nuevos aparecen aquí solos.', 'التقديرات والملحقات والأوراق الموقّعة والتقارير الخاصة بمطالبتك. تظهر الأوراق الجديدة هنا تلقائيًا.', '理赔的估价、补充申请、已签文件和报告。新文件会自动显示在这里。', '請求に関する見積・追加申請・署名済み書類・報告書です。新しい書類は自動で表示されます。', 'Dự toán, bổ sung, giấy tờ đã ký và báo cáo cho hồ sơ của bạn. Giấy tờ mới tự hiện ở đây.', '청구에 필요한 견적, 추가 청구, 서명 서류, 보고서입니다. 새 서류는 자동으로 표시됩니다.'],
'GrayCo\'s estimate / scope': ['Presupuesto / alcance de GrayCo', 'تقدير GrayCo / نطاق العمل', 'GrayCo 的估价/工程范围', 'GrayCo の見積・工事範囲', 'Dự toán / phạm vi của GrayCo', 'GrayCo 견적/작업 범위'],
'Signed work authorization / assignment': ['Autorización de trabajo / cesión firmada', 'تفويض العمل / التنازل الموقّع', '已签施工授权/转让书', '署名済みの工事承諾書・譲渡書', 'Giấy ủy quyền thi công / chuyển nhượng đã ký', '서명된 작업 승인서/양도서'],
'Certificate of completion': ['Certificado de terminación', 'شهادة إتمام العمل', '完工证明', '工事完了証明書', 'Giấy chứng nhận hoàn thành', '완공 증명서'],
'Damage photos': ['Fotos de los daños', 'صور الأضرار', '损坏照片', '損害の写真', 'Ảnh thiệt hại', '피해 사진'],
'See the damage photos': ['Ver las fotos de los daños', 'عرض صور الأضرار', '查看损坏照片', '損害の写真を見る', 'Xem ảnh thiệt hại', '피해 사진 보기'],
'Other papers': ['Otros papeles', 'أوراق أخرى', '其他文件', 'その他の書類', 'Giấy tờ khác', '기타 서류'],
'What you owe': ['Lo que usted debe', 'ما عليك دفعه', '您应付的款项', 'お支払い額', 'Số tiền bạn phải trả', '내실 금액'],
'Your deductible': ['Su deducible', 'مبلغ التحمّل الخاص بك', '您的免赔额', 'お客様の免責金額', 'Phần khấu trừ của bạn', '자기부담금'],
'We need this': ['Nos falta este dato', 'نحتاج هذه المعلومة', '需要您提供', '確認が必要です', 'Chúng tôi cần thông tin này', '확인이 필요합니다'],
'Upgrades / not covered': ['Mejoras / no cubierto', 'ترقيات / غير مغطى', '升级/不承保项目', 'グレードアップ・補償対象外', 'Nâng cấp / không được bảo hiểm', '업그레이드/보장 제외'],
'Paid by you': ['Pagado por usted', 'ما دفعته', '您已付', 'お支払い済み', 'Bạn đã trả', '납부하신 금액'],
'Your balance': ['Su saldo', 'الرصيد المتبقي عليك', '您的余额', '残額', 'Số dư của bạn', '잔액'],
'Your part (deductible + upgrades)': ['Su parte (deducible + mejoras)', 'حصتك (مبلغ التحمّل + الترقيات)', '您承担的部分（免赔额 + 升级）', 'お客様負担分（免責金額＋グレードアップ）', 'Phần của bạn (khấu trừ + nâng cấp)', '고객님 부담분(자기부담금 + 업그레이드)'],
'Your part so far, without your deductible': ['Su parte hasta ahora, sin su deducible', 'حصتك حتى الآن، بدون مبلغ التحمّل', '您目前承担的部分（不含免赔额）', '現時点のお客様負担分（免責金額を除く）', 'Phần của bạn đến nay, chưa gồm phần khấu trừ', '현재까지의 부담분(자기부담금 제외)'],
'We do not have your deductible yet. It is on your insurance papers. Send it to us in Messages, or call us.': ['Todavía no tenemos su deducible. Está en los papeles de su seguro. Envíenoslo en Mensajes o llámenos.', 'ليس لدينا مبلغ التحمّل بعد. ستجده في أوراق التأمين. أرسله إلينا في «الرسائل» أو اتصل بنا.', '我们还没有您的免赔额。它写在您的保险文件上。请通过“消息”告诉我们，或致电我们。', '免責金額をまだ伺っていません。保険の書類に記載があります。メッセージまたはお電話でお知らせください。', 'Chúng tôi chưa có số tiền khấu trừ của bạn. Số này có trên giấy tờ bảo hiểm. Hãy gửi cho chúng tôi trong Tin nhắn hoặc gọi điện.', '자기부담금 정보가 아직 없습니다. 보험 서류에 적혀 있습니다. 메시지로 보내 주시거나 전화해 주세요.'],
'We have a payment on this job and our office is checking who made it. {amt} of your part waits for that. You do not need to pay it right now.': ['Tenemos un pago en este trabajo y nuestra oficina está revisando quién lo hizo. {amt} de su parte espera por eso. No tiene que pagarlo ahora.', 'لدينا دفعة على هذا العمل ويتحقق مكتبنا ممّن دفعها. مبلغ {amt} من حصتك بانتظار ذلك. لا يلزمك دفعه الآن.', '此工程有一笔付款，我们的办公室正在核实付款人。您承担部分中的 {amt} 正等待核实，目前无需支付。', 'この工事に入金があり、どなたからのものか確認中です。お客様負担分のうち {amt} は確認待ちのため、今はお支払い不要です。', 'Có một khoản thanh toán cho công trình này và văn phòng đang kiểm tra ai đã trả. {amt} trong phần của bạn đang chờ. Hiện bạn chưa cần trả.', '이 공사에 입금된 금액이 있어 누가 냈는지 확인 중입니다. 부담분 중 {amt}은 확인을 기다리고 있으니 지금 내지 않으셔도 됩니다.'],
'We have a payment on this job and our office is checking who made it. You do not need to pay your part right now.': ['Tenemos un pago en este trabajo y nuestra oficina está revisando quién lo hizo. No tiene que pagar su parte ahora.', 'لدينا دفعة على هذا العمل ويتحقق مكتبنا ممّن دفعها. لا يلزمك دفع حصتك الآن.', '此工程有一笔付款，我们的办公室正在核实付款人。您目前无需支付您承担的部分。', 'この工事に入金があり、どなたからのものか確認中です。今はお支払い不要です。', 'Có một khoản thanh toán cho công trình này và văn phòng đang kiểm tra ai đã trả. Hiện bạn chưa cần trả phần của mình.', '이 공사에 입금된 금액이 있어 누가 냈는지 확인 중입니다. 지금은 부담분을 내지 않으셔도 됩니다.'],
'How to pay your part': ['Cómo pagar su parte', 'كيف تدفع حصتك', '如何支付您承担的部分', 'お支払い方法', 'Cách trả phần của bạn', '부담분 납부 방법'],
'Insurance checks': ['Cheques del seguro', 'شيكات التأمين', '保险支票', '保険会社からの小切手', 'Séc bảo hiểm', '보험금 수표'],
'No insurance checks yet.': ['Todavía no hay cheques del seguro.', 'لا توجد شيكات تأمين بعد.', '还没有保险支票。', '保険会社からの小切手はまだありません。', 'Chưa có séc bảo hiểm.', '아직 보험금 수표가 없습니다.'],
'Approved by your insurance company': ['Aprobado por su compañía de seguros', 'المبلغ الموافق عليه من شركة التأمين', '保险公司已批准', '保険会社の承認額', 'Công ty bảo hiểm đã duyệt', '보험회사 승인 금액'],
'Payments made': ['Pagos hechos', 'الدفعات المسددة', '已付款项', 'お支払い履歴', 'Các khoản đã trả', '납부 내역'],
'No payments yet.': ['Todavía no hay pagos.', 'لا توجد دفعات بعد.', '还没有付款。', 'お支払いはまだありません。', 'Chưa có khoản thanh toán nào.', '아직 납부 내역이 없습니다.'],
'Pay applications': ['Solicitudes de pago', 'طلبات الدفع', '付款申请', '出来高請求', 'Đề nghị thanh toán', '기성 청구'],
'Pay applications and invoices': ['Solicitudes de pago y facturas', 'طلبات الدفع والفواتير', '付款申请和发票', '出来高請求と請求書', 'Đề nghị thanh toán và hóa đơn', '기성 청구와 청구서'],
'Pay application / final invoice': ['Solicitud de pago / factura final', 'طلب الدفع / الفاتورة النهائية', '付款申请/最终发票', '出来高請求・最終請求書', 'Đề nghị thanh toán / hóa đơn cuối', '기성 청구/최종 청구서'],
'Pay app #{name}': ['Solicitud de pago #{name}', 'طلب الدفع رقم {name}', '付款申请 #{name}', '出来高請求 #{name}', 'Đề nghị thanh toán #{name}', '기성 청구 #{name}'],
'Approve pay app #{name}': ['Aprobar la solicitud de pago #{name}', 'الموافقة على طلب الدفع رقم {name}', '批准付款申请 #{name}', '出来高請求 #{name} を承認', 'Duyệt đề nghị thanh toán #{name}', '기성 청구 #{name} 승인'],
'Waiting for your approval': ['Esperando su aprobación', 'بانتظار موافقتك', '等待您批准', '承認待ち', 'Đang chờ bạn duyệt', '승인 대기 중'],
'Type your name to approve': ['Escriba su nombre para aprobar', 'اكتب اسمك للموافقة', '输入姓名以批准', '承認するにはお名前を入力', 'Nhập tên của bạn để duyệt', '승인하려면 이름을 입력하세요'],
'Type your name to approve.': ['Escriba su nombre para aprobar.', 'اكتب اسمك للموافقة.', '请输入姓名以批准。', '承認するにはお名前を入力してください。', 'Hãy nhập tên của bạn để duyệt.', '승인하려면 이름을 입력하세요.'],
'Note to GrayCo (optional)': ['Nota para GrayCo (opcional)', 'ملاحظة إلى GrayCo (اختياري)', '给 GrayCo 的备注（可选）', 'GrayCo への連絡事項（任意）', 'Ghi chú cho GrayCo (không bắt buộc)', 'GrayCo에 남길 메모(선택)'],
'Retainage held': ['Retención guardada', 'المبلغ المحتجز', '已扣保留金', '保留金', 'Tiền giữ lại', '유보금'],
'Retainage released': ['Retención liberada', 'المبلغ المحتجز المصروف', '已释放保留金', '支払済みの保留金', 'Tiền giữ lại đã trả', '지급된 유보금'],
'Contract & payments': ['Contrato y pagos', 'العقد والدفعات', '合同与付款', '契約とお支払い', 'Hợp đồng và thanh toán', '계약 및 납부'],
'Contract to date': ['Contrato a la fecha', 'قيمة العقد حتى الآن', '截至目前合同金额', '現時点の契約額', 'Hợp đồng đến nay', '현재 계약 금액'],
'Billing questions, lien waivers, sworn statements': ['Preguntas de facturación, renuncias de gravamen, declaraciones juradas', 'أسئلة الفواتير والتنازل عن الرهن والإقرارات المحلّفة', '账单问题、留置权放弃书、宣誓声明', '請求に関する質問・先取特権放棄書・宣誓書', 'Câu hỏi về hóa đơn, giấy miễn quyền giữ, bản khai có tuyên thệ', '청구 문의, 유치권 포기서, 선서 진술서'],
'Insurance claims': ['Reclamos de seguro', 'مطالبات التأمين', '保险理赔', '保険請求', 'Hồ sơ bồi thường bảo hiểm', '보험 청구'],
'Bid submitted': ['Oferta presentada', 'تم تقديم العرض', '已投标', '入札提出', 'Đã nộp thầu', '입찰 제출'],
'Awarded / subcontract signed': ['Adjudicado / subcontrato firmado', 'تمت الترسية / توقيع عقد الباطن', '已中标/分包合同已签', '受注・下請契約締結', 'Trúng thầu / đã ký hợp đồng phụ', '낙찰/하도급 계약 체결'],
'Scheduled / mobilizing': ['Programado / movilizando', 'مجدول / التجهيز للموقع', '已安排/进场准备', '日程決定・着工準備', 'Đã lên lịch / chuẩn bị vào công trường', '일정 확정/착수 준비'],
'Request a change order': ['Pedir una orden de cambio', 'طلب أمر تغيير', '申请变更单', '変更注文を依頼', 'Yêu cầu lệnh thay đổi', '변경 주문 요청'],
'Nothing yet. Ask for a change order on this job.': ['Nada todavía. Pida una orden de cambio en este trabajo.', 'لا شيء بعد. يمكنك طلب أمر تغيير لهذا العمل.', '还没有内容。可为此工程申请变更单。', 'まだありません。この工事の変更注文を依頼できます。', 'Chưa có gì. Bạn có thể yêu cầu lệnh thay đổi cho công trình này.', '아직 없습니다. 이 공사의 변경 주문을 요청하세요.'],
'Thank you for working with GrayCo. Your project with us, in one place for your team.': ['Gracias por trabajar con GrayCo. Su proyecto con nosotros, en un solo lugar para su equipo.', 'شكرًا لعملك مع GrayCo. مشروعك معنا في مكان واحد لفريقك.', '感谢您与 GrayCo 合作。您的团队可以在一处查看项目。', 'GrayCo をご利用いただきありがとうございます。プロジェクトの情報をチーム全員がここで確認できます。', 'Cảm ơn bạn đã hợp tác với GrayCo. Dự án của bạn với chúng tôi, ở một nơi cho cả nhóm.', 'GrayCo와 함께해 주셔서 감사합니다. 팀 모두가 한곳에서 프로젝트를 확인할 수 있습니다.'],
'Schedule': ['Calendario', 'الجدول الزمني', '日程', 'スケジュール', 'Lịch', '일정'],
'Our schedule and progress on the job.': ['Nuestro calendario y avance en la obra.', 'جدولنا وتقدّمنا في العمل.', '我们的日程和施工进度。', '工事の日程と進み具合。', 'Lịch và tiến độ của chúng tôi.', '공사 일정과 진행 상황.'],
'Plans, signed contracts, lien waivers and our COI and W-9.': ['Planos, contratos firmados, renuncias de gravamen y nuestro COI y W-9.', 'المخططات والعقود الموقّعة والتنازل عن الرهن وشهادة التأمين ونموذج W-9 الخاص بنا.', '图纸、已签合同、留置权放弃书以及我们的保险证明和 W-9。', '図面・署名済み契約書・先取特権放棄書・当社の保険証明書と W-9。', 'Bản vẽ, hợp đồng đã ký, giấy miễn quyền giữ, chứng nhận bảo hiểm và W-9 của chúng tôi.', '도면, 서명된 계약서, 유치권 포기서, 당사 보험증명서와 W-9.'],
'Review, approve and sign change orders online.': ['Revise, apruebe y firme órdenes de cambio en línea.', 'راجع أوامر التغيير ووافق عليها ووقّعها عبر الإنترنت.', '在线查看、批准并签署变更单。', '変更注文書の確認・承認・署名をオンラインで。', 'Xem, duyệt và ký lệnh thay đổi trên mạng.', '변경 주문서를 온라인으로 확인하고 승인·서명하세요.'],
'See each one and where it stands.': ['Vea cada una y en qué estado está.', 'اطّلع على كل منها وحالتها.', '查看每一份及其状态。', 'それぞれの状況を確認できます。', 'Xem từng mục và tình trạng.', '각 항목과 처리 상태를 확인하세요.'],
'Message our project manager right from here.': ['Escriba a nuestro gerente de proyecto desde aquí.', 'راسل مدير المشروع لدينا من هنا مباشرة.', '直接在此给我们的项目经理发消息。', 'ここから担当のプロジェクトマネージャーに連絡できます。', 'Nhắn cho quản lý dự án của chúng tôi ngay tại đây.', '여기서 바로 프로젝트 매니저에게 메시지를 보내세요.'],
'Everyone here signs in with their own e-mail or mobile number and sees your jobs, documents, invoices, payments and messages.': ['Todos aquí entran con su propio correo o número de celular y ven sus trabajos, documentos, facturas, pagos y mensajes.', 'يدخل كل شخص هنا ببريده الإلكتروني أو رقم هاتفه ويرى أعمالك ومستنداتك وفواتيرك ودفعاتك ورسائلك.', '这里的每个人都用自己的邮箱或手机号登录，可以看到您的工程、文件、发票、付款和消息。', 'ここにいる方はそれぞれのメールまたは携帯番号でサインインし、工事・書類・請求書・お支払い・メッセージを見られます。', 'Mỗi người ở đây đăng nhập bằng e-mail hoặc số điện thoại riêng và xem được công trình, giấy tờ, hóa đơn, thanh toán và tin nhắn của bạn.', '여기 있는 분들은 각자의 이메일이나 휴대전화 번호로 로그인해 공사, 서류, 청구서, 납부 내역, 메시지를 볼 수 있습니다.'],
'Something wrong on the job?': ['¿Algo está mal en el trabajo?', 'هل هناك مشكلة في العمل؟', '工程有问题吗？', '工事に問題がありますか？', 'Có gì không ổn ở công trình?', '공사에 문제가 있나요?'],
'Or call': ['O llame', 'أو اتصل', '或致电', 'またはお電話', 'Hoặc gọi', '또는 전화'],
/* the property manager's pages (portal-pm.js has English and Spanish itself; the other languages come from here) */
'Your properties': ['Sus propiedades', 'عقاراتك', '您的物业', 'お客様の物件', 'Các bất động sản của bạn', '고객님의 건물'],
'{n} project': ['{n} proyecto', '{n} مشروع', '{n} 个工程', '工事 {n} 件', '{n} công trình', '공사 {n}건'],
'{n} projects': ['{n} proyectos', '{n} مشاريع', '{n} 个工程', '工事 {n} 件', '{n} công trình', '공사 {n}건'],
'{n} property': ['{n} propiedad', '{n} عقار', '{n} 处物业', '物件 {n} 件', '{n} bất động sản', '건물 {n}곳'],
'{n} properties': ['{n} propiedades', '{n} عقارات', '{n} 处物业', '物件 {n} 件', '{n} bất động sản', '건물 {n}곳'],
'Request work': ['Pedir trabajo', 'طلب عمل', '申请施工', '工事を依頼', 'Yêu cầu công việc', '작업 요청'],
'Unit turn': ['Preparar unidad', 'تجهيز وحدة', '单元翻新', '退去後の原状回復', 'Làm mới căn hộ', '세대 정비'],
'Message board': ['Tablero de mensajes', 'لوحة الرسائل', '留言板', '掲示板', 'Bảng tin nhắn', '메시지 게시판'],
'Profile & budget': ['Perfil y presupuesto', 'الملف والميزانية', '资料与预算', 'プロフィールと予算', 'Hồ sơ và ngân sách', '프로필 및 예산'],
'Your requests': ['Sus solicitudes', 'طلباتك', '您的申请', 'ご依頼一覧', 'Yêu cầu của bạn', '요청 내역'],
'No requests yet. Tap ＋ Request work or ＋ Unit turn — add photos right from your phone.': ['Todavía no hay solicitudes. Toque ＋ Pedir trabajo o ＋ Preparar unidad — agregue fotos desde su teléfono.', 'لا توجد طلبات بعد. اضغط ＋ طلب عمل أو ＋ تجهيز وحدة، وأضف الصور من هاتفك مباشرة.', '还没有申请。点“申请施工”或“单元翻新”，可直接用手机添加照片。', 'まだ依頼はありません。「工事を依頼」か「退去後の原状回復」をタップし、スマホから写真を追加できます。', 'Chưa có yêu cầu. Chạm ＋ Yêu cầu công việc hoặc ＋ Làm mới căn hộ, thêm ảnh ngay từ điện thoại.', '아직 요청이 없습니다. ＋ 작업 요청 또는 ＋ 세대 정비를 누르고 휴대전화에서 바로 사진을 추가하세요.'],
'Show all {n}': ['Ver las {n}', 'عرض الكل ({n})', '显示全部 {n}', 'すべて表示（{n}）', 'Xem tất cả {n}', '모두 보기 {n}'],
'Requested — GrayCo is reviewing': ['Solicitado — GrayCo lo está revisando', 'تم الطلب — GrayCo تراجعه', '已申请 — GrayCo 正在查看', '依頼済み — GrayCo が確認中', 'Đã yêu cầu — GrayCo đang xem', '요청됨 — GrayCo 검토 중'],
'Not possible': ['No es posible', 'غير ممكن', '无法办理', '対応できません', 'Không thể thực hiện', '불가'],
'Job set up': ['Trabajo creado', 'تم إنشاء العمل', '工程已建立', '工事を登録済み', 'Đã tạo công việc', '작업 등록됨'],
'Estimate being prepared': ['Preparando el presupuesto', 'يجري إعداد التقدير', '正在准备估价', '見積を作成中', 'Đang lập báo giá', '견적 준비 중'],
'Small jobs': ['Trabajos pequeños', 'أعمال صغيرة', '小型工程', '小工事', 'Việc nhỏ', '소규모 작업'],
'Active': ['Activos', 'جارٍ', '进行中', '進行中', 'Đang làm', '진행 중'],
'Completed': ['Terminados', 'مكتمل', '已完成', '完了', 'Đã xong', '완료'],
'Scheduled {d}': ['Programado {d}', 'مجدول {d}', '已安排 {d}', '予定 {d}', 'Đã hẹn {d}', '예정 {d}'],
'Finished {d}': ['Terminado {d}', 'انتهى {d}', '完成于 {d}', '完了 {d}', 'Xong {d}', '완료 {d}'],
'No projects here yet.': ['Todavía no hay proyectos aquí.', 'لا توجد مشاريع هنا بعد.', '这里还没有工程。', 'ここにはまだ工事がありません。', 'Chưa có công trình nào ở đây.', '아직 공사가 없습니다.'],
'Other addresses': ['Otras direcciones', 'عناوين أخرى', '其他地址', 'その他の住所', 'Địa chỉ khác', '기타 주소'],
'{n} units': ['{n} unidades', '{n} وحدات', '{n} 个单元', '{n} 戸', '{n} căn', '{n}세대'],
'Start': ['Inicio', 'البداية', '开始', '開始', 'Bắt đầu', '시작'],
'{n} open request': ['{n} solicitud abierta', '{n} طلب مفتوح', '{n} 个未完成申请', '未完了の依頼 {n} 件', '{n} yêu cầu đang mở', '처리 중 요청 {n}건'],
'{n} open requests': ['{n} solicitudes abiertas', '{n} طلبات مفتوحة', '{n} 个未完成申请', '未完了の依頼 {n} 件', '{n} yêu cầu đang mở', '처리 중 요청 {n}건'],
'new message': ['mensaje nuevo', 'رسالة جديدة', '新消息', '新しいメッセージ', 'tin nhắn mới', '새 메시지'],
'Add your properties (name, buildings, units) in 👤 Profile so your projects group by property.': ['Agregue sus propiedades (nombre, edificios, unidades) en 👤 Perfil para agrupar sus proyectos.', 'أضف عقاراتك (الاسم والمباني والوحدات) في 👤 الملف لتُجمع مشاريعك حسب العقار.', '在 👤 资料中添加您的物业（名称、楼栋、单元），工程就会按物业分组。', '👤 プロフィールに物件（名前・棟・戸）を登録すると、工事が物件ごとにまとまります。', 'Thêm bất động sản (tên, tòa nhà, căn) trong 👤 Hồ sơ để công trình được nhóm theo nơi.', '👤 프로필에 건물(이름, 동, 세대)을 추가하면 공사가 건물별로 정리됩니다.'],
'Loading your properties…': ['Cargando sus propiedades…', 'جارٍ تحميل عقاراتك…', '正在加载您的物业…', '物件を読み込み中…', 'Đang tải…', '불러오는 중…'],
'Could not load — check your signal and try again.': ['No se pudo cargar — revise su señal e intente otra vez.', 'تعذّر التحميل — تحقق من الإشارة وحاول مرة أخرى.', '无法加载 — 请检查信号后重试。', '読み込めません。電波を確認してもう一度お試しください。', 'Không tải được — kiểm tra sóng rồi thử lại.', '불러오지 못했습니다. 신호를 확인하고 다시 시도하세요.'],
'Send request': ['Enviar solicitud', 'إرسال الطلب', '发送申请', '依頼を送信', 'Gửi yêu cầu', '요청 보내기'],
'Property': ['Propiedad', 'العقار', '物业', '物件', 'Bất động sản', '건물'],
'Pick the property…': ['Escoja la propiedad…', 'اختر العقار…', '选择物业…', '物件を選択…', 'Chọn bất động sản…', '건물 선택…'],
'Building': ['Edificio', 'المبنى', '楼栋', '棟', 'Tòa nhà', '동'],
'Unit': ['Unidad', 'الوحدة', '单元', '部屋番号', 'Căn', '호실'],
'Unit (required)': ['Unidad (obligatorio)', 'الوحدة (مطلوب)', '单元（必填）', '部屋番号（必須）', 'Căn (bắt buộc)', '호실(필수)'],
'What is needed?': ['Qué se necesita?', 'ما المطلوب؟', '需要什么？', '何が必要ですか？', 'Cần làm gì?', '무엇이 필요한가요?'],
'Pick one…': ['Escoja uno…', 'اختر…', '请选择…', '選択してください…', 'Chọn…', '선택…'],
'Details': ['Detalles', 'التفاصيل', '详情', '詳細', 'Chi tiết', '상세 내용'],
'What do you need? A few words is fine.': ['Qué necesita? Unas palabras están bien.', 'ماذا تحتاج؟ بضع كلمات تكفي.', '您需要什么？几个字即可。', 'ご用件を一言どうぞ。', 'Bạn cần gì? Vài từ là đủ.', '무엇이 필요하신가요? 짧게 적어 주세요.'],
'Photos / videos': ['Fotos / videos', 'صور / فيديو', '照片/视频', '写真・動画', 'Ảnh / video', '사진/동영상'],
'Add photos or a short video': ['Agregar fotos o un video corto', 'أضف صورًا أو فيديو قصيرًا', '添加照片或短视频', '写真か短い動画を追加', 'Thêm ảnh hoặc video ngắn', '사진 또는 짧은 동영상 추가'],
'Up to 8. Photos are made smaller for you; a video must be under 4 MB.': ['Hasta 8. Las fotos se achican solas; un video debe pesar menos de 4 MB.', 'حتى 8. نصغّر الصور لك؛ ويجب أن يكون الفيديو أقل من 4 ميغابايت.', '最多 8 个。照片会自动缩小；视频须小于 4 MB。', '最大 8 件。写真は自動で小さくなります。動画は 4 MB 未満。', 'Tối đa 8. Ảnh được thu nhỏ giúp bạn; video phải dưới 4 MB.', '최대 8개. 사진은 자동으로 줄어들며 동영상은 4MB 미만이어야 합니다.'],
'Access / best time': ['Acceso / mejor hora', 'الدخول / أفضل وقت', '进入方式/合适时间', '入室方法・都合のよい時間', 'Cách vào / giờ tiện nhất', '출입 방법/편한 시간'],
'e.g. key at the office, tenant home after 3 PM': ['p. ej. llave en la oficina, inquilino en casa después de las 3 PM', 'مثال: المفتاح في المكتب، المستأجر في البيت بعد 3 م', '例如：钥匙在办公室，租户下午 3 点后在家', '例：鍵は管理室、入居者は午後3時以降在宅', 'vd: chìa khóa ở văn phòng, người thuê có nhà sau 3 giờ chiều', '예: 열쇠는 관리실, 세입자는 오후 3시 이후 재택'],
'PO number': ['Número de PO', 'رقم أمر الشراء (PO)', 'PO 订单号', '注文番号（PO）', 'Số PO', 'PO 번호'],
'PO number (your company needs one)': ['Número de PO (su compañía lo pide)', 'رقم أمر الشراء PO (شركتك تطلبه)', 'PO 订单号（贵公司要求）', '注文番号 PO（御社で必須）', 'Số PO (công ty bạn yêu cầu)', 'PO 번호(귀사 필수)'],
'Move-out date': ['Fecha de salida', 'تاريخ الإخلاء', '搬出日期', '退去日', 'Ngày dọn đi', '퇴거일'],
'Ready by': ['Lista para', 'جاهزة بحلول', '完工日期', '完了希望日', 'Xong trước ngày', '완료 희망일'],
'What does the unit need?': ['Qué necesita la unidad?', 'ما الذي تحتاجه الوحدة؟', '这个单元需要什么？', '部屋に必要な作業は？', 'Căn này cần gì?', '세대에 필요한 작업은?'],
'Anything else (optional)': ['Algo más (opcional)', 'أي شيء آخر (اختياري)', '其他说明（可选）', 'その他（任意）', 'Điều khác (không bắt buộc)', '기타(선택)'],
'Preview — only the customer can send.': ['Vista previa — solo el cliente puede enviar.', 'معاينة — العميل فقط يمكنه الإرسال.', '预览 — 只有客户可以发送。', 'プレビュー — 送信できるのはお客様だけです。', 'Bản xem trước — chỉ khách hàng gửi được.', '미리보기 — 고객만 보낼 수 있습니다.'],
'Pick the property.': ['Escoja la propiedad.', 'اختر العقار.', '请选择物业。', '物件を選択してください。', 'Hãy chọn bất động sản.', '건물을 선택하세요.'],
'Type the unit.': ['Escriba la unidad.', 'اكتب رقم الوحدة.', '请输入单元。', '部屋番号を入力してください。', 'Hãy nhập số căn.', '호실을 입력하세요.'],
'Pick what is needed.': ['Escoja qué se necesita.', 'اختر ما هو مطلوب.', '请选择需要什么。', '必要な作業を選択してください。', 'Hãy chọn việc cần làm.', '필요한 작업을 선택하세요.'],
'Your company needs a PO number. Type it, or tap Send again to send without one.': ['Su compañía pide un número de PO. Escríbalo, o toque Enviar otra vez para enviarlo sin número.', 'شركتك تطلب رقم PO. اكتبه، أو اضغط إرسال مرة أخرى للإرسال بدونه.', '贵公司需要 PO 订单号。请输入，或再点一次发送以不带订单号发送。', '御社では注文番号（PO）が必要です。入力するか、もう一度送信を押すと番号なしで送れます。', 'Công ty bạn cần số PO. Hãy nhập, hoặc chạm Gửi lần nữa để gửi không có số.', '귀사는 PO 번호가 필요합니다. 입력하거나, 다시 보내기를 누르면 번호 없이 보냅니다.'],
'Tell us what you need (a few words is fine).': ['Díganos qué necesita (unas palabras están bien).', 'أخبرنا بما تحتاجه (بضع كلمات تكفي).', '请告诉我们您需要什么（几个字即可）。', 'ご用件をお書きください（一言で結構です）。', 'Hãy cho biết bạn cần gì (vài từ là đủ).', '필요한 내용을 알려 주세요(짧게도 괜찮습니다).'],
'Thank you — GrayCo has your request.': ['Gracias — GrayCo recibió su solicitud.', 'شكرًا لك — وصل طلبك إلى GrayCo.', '谢谢 — GrayCo 已收到您的申请。', 'ありがとうございます。GrayCo がご依頼を受け取りました。', 'Cảm ơn — GrayCo đã nhận yêu cầu của bạn.', '감사합니다. GrayCo가 요청을 받았습니다.'],
'Someone from our team will be with you shortly. You can follow it under “Your requests”.': ['Alguien de nuestro equipo se comunicará con usted en breve. Puede seguirla en “Sus solicitudes”.', 'سيتواصل معك أحد أفراد فريقنا قريبًا. يمكنك متابعته تحت “طلباتك”.', '我们的团队会很快与您联系。您可以在“您的申请”中查看进度。', '担当者がまもなくご連絡します。「ご依頼一覧」で確認できます。', 'Nhóm của chúng tôi sẽ sớm liên hệ. Bạn có thể theo dõi trong “Yêu cầu của bạn”.', '곧 담당자가 연락드립니다. “요청 내역”에서 확인할 수 있습니다.'],
'General': ['General', 'عام', '综合', '全般', 'Chung', '일반'],
'Write a message…': ['Escriba un mensaje…', 'اكتب رسالة…', '写留言…', 'メッセージを書く…', 'Viết tin nhắn…', '메시지 작성…'],
'Post': ['Publicar', 'نشر', '发布', '投稿', 'Đăng', '게시'],
'No messages yet. Ask anything — your GrayCo team answers here.': ['Todavía no hay mensajes. Pregunte lo que sea — su equipo de GrayCo contesta aquí.', 'لا توجد رسائل بعد. اسأل ما تشاء، وفريق GrayCo يجيب هنا.', '还没有留言。有问题尽管问，GrayCo 团队会在这里回复。', 'まだメッセージはありません。何でもお尋ねください。GrayCo がここでお答えします。', 'Chưa có tin nhắn. Cứ hỏi, nhóm GrayCo sẽ trả lời tại đây.', '아직 메시지가 없습니다. 무엇이든 물어보세요. GrayCo 팀이 여기서 답합니다.'],
'Profile & yearly budget': ['Perfil y presupuesto anual', 'الملف والميزانية السنوية', '资料与年度预算', 'プロフィールと年間予算', 'Hồ sơ và ngân sách năm', '프로필 및 연간 예산'],
'Management company': ['Compañía administradora', 'شركة الإدارة', '物业管理公司', '管理会社', 'Công ty quản lý', '관리 회사'],
'Your title': ['Su cargo', 'المسمّى الوظيفي', '您的职位', '役職', 'Chức danh của bạn', '직함'],
'Call me': ['Llámeme', 'اتصلوا بي', '给我打电话', '電話', 'Gọi cho tôi', '전화'],
'Text me': ['Envíeme un texto', 'راسلوني نصيًا', '给我发短信', 'SMS', 'Nhắn tin cho tôi', '문자'],
'E-mail me': ['Envíeme un correo', 'راسلوني بالبريد', '给我发邮件', 'メール', 'Gửi e-mail cho tôi', '이메일'],
'Message me in the portal': ['Escríbame en el portal', 'راسلوني في البوابة', '在门户里给我留言', 'ポータルのメッセージ', 'Nhắn trong cổng thông tin', '포털 메시지'],
'Billing': ['Facturación', 'الفوترة', '账单', '請求', 'Thanh toán', '청구'],
'Billing contact': ['Contacto de facturación', 'مسؤول الفوترة', '账单联系人', '請求担当者', 'Người phụ trách hóa đơn', '청구 담당자'],
'Billing e-mail': ['Correo de facturación', 'بريد الفوترة', '账单邮箱', '請求用メール', 'E-mail hóa đơn', '청구 이메일'],
'Billing phone': ['Teléfono de facturación', 'هاتف الفوترة', '账单电话', '請求用電話', 'Điện thoại hóa đơn', '청구 전화'],
'We need a PO number on every job': ['Necesitamos un número de PO en cada trabajo', 'نحتاج رقم PO لكل عمل', '每项工程都需要 PO 订单号', 'すべての工事に注文番号（PO）が必要', 'Mọi công việc đều cần số PO', '모든 작업에 PO 번호가 필요합니다'],
'PO / billing notes': ['Notas de PO / facturación', 'ملاحظات PO / الفوترة', 'PO/账单备注', '注文番号・請求のメモ', 'Ghi chú PO / hóa đơn', 'PO/청구 메모'],
'Properties': ['Propiedades', 'العقارات', '物业', '物件', 'Bất động sản', '건물'],
'Add a property': ['Agregar una propiedad', 'أضف عقارًا', '添加物业', '物件を追加', 'Thêm bất động sản', '건물 추가'],
'Property name': ['Nombre de la propiedad', 'اسم العقار', '物业名称', '物件名', 'Tên bất động sản', '건물 이름'],
'Addresses / buildings (one per line)': ['Direcciones / edificios (una por línea)', 'العناوين / المباني (واحد في كل سطر)', '地址/楼栋（每行一个）', '住所・棟（1 行に 1 つ）', 'Địa chỉ / tòa nhà (mỗi dòng một)', '주소/동(한 줄에 하나)'],
'Unit numbers (optional)': ['Números de unidad (opcional)', 'أرقام الوحدات (اختياري)', '单元号（可选）', '部屋番号（任意）', 'Số căn (không bắt buộc)', '호실 번호(선택)'],
'How many units': ['Cuántas unidades', 'عدد الوحدات', '单元数量', '戸数', 'Bao nhiêu căn', '세대 수'],
'Yearly budget items': ['Presupuesto anual', 'بنود الميزانية السنوية', '年度预算项目', '年間予算の項目', 'Các mục ngân sách năm', '연간 예산 항목'],
'Plan the year with us: what you want done, when, and your budget for it. Your GrayCo team sees this.': ['Planee el año con nosotros: qué quiere hacer, cuándo y su presupuesto. Su equipo de GrayCo lo ve.', 'خطّط للسنة معنا: ما تريد إنجازه ومتى وميزانيته. يرى فريق GrayCo ذلك.', '和我们一起规划全年：要做什么、何时做、预算多少。GrayCo 团队可以看到。', '年間の計画を一緒に：内容・時期・予算。GrayCo の担当者が確認します。', 'Lên kế hoạch năm với chúng tôi: việc cần làm, khi nào, ngân sách. Nhóm GrayCo xem được.', '한 해 계획을 함께 세우세요: 할 일, 시기, 예산. GrayCo 팀이 확인합니다.'],
'Add a budget item': ['Agregar un renglón', 'أضف بندًا', '添加预算项目', '予算項目を追加', 'Thêm mục ngân sách', '예산 항목 추가'],
'Item': ['Trabajo', 'البند', '项目', '項目', 'Mục', '항목'],
'When (month / quarter)': ['Cuándo (mes / trimestre)', 'متى (شهر / ربع سنة)', '时间（月/季度）', '時期（月・四半期）', 'Khi nào (tháng / quý)', '시기(월/분기)'],
'Budget $': ['Presupuesto $', 'الميزانية $', '预算 $', '予算 $', 'Ngân sách $', '예산 $'],
'Status': ['Estado', 'الحالة', '状态', '状態', 'Tình trạng', '상태'],
'All properties': ['Todas las propiedades', 'كل العقارات', '所有物业', 'すべての物件', 'Tất cả bất động sản', '모든 건물'],
'Planned': ['Planeado', 'مخطط', '已计划', '計画', 'Dự kiến', '계획'],
'Requested': ['Solicitado', 'مطلوب', '已申请', '依頼済み', 'Đã yêu cầu', '요청됨'],
'Photo': ['Foto', 'صورة', '照片', '写真', 'Ảnh', '사진'],
'Paint': ['Pintura', 'دهان', '油漆', '塗装', 'Sơn', '페인트'],
'Cleaning': ['Limpieza', 'تنظيف', '清洁', '清掃', 'Dọn dẹp', '청소'],
'Repairs': ['Reparaciones', 'إصلاحات', '维修', '修理', 'Sửa chữa', '수리'],
'Doors & locks': ['Puertas y cerraduras', 'أبواب وأقفال', '门和锁', 'ドアと鍵', 'Cửa và khóa', '문과 잠금장치'],
'Fixtures & lights': ['Lámparas y accesorios', 'تجهيزات وإضاءة', '洁具和灯具', '器具と照明', 'Thiết bị và đèn', '설비와 조명'],
'Blinds': ['Persianas', 'ستائر', '百叶窗', 'ブラインド', 'Rèm', '블라인드'],
'Drywall patch': ['Parches de paredes', 'ترقيع الجدار', '墙面修补', '壁の補修', 'Vá tường', '벽 보수'],
'Carpet cleaning': ['Limpieza de alfombra', 'تنظيف السجاد', '地毯清洗', 'カーペット清掃', 'Giặt thảm', '카펫 청소'],
'Fire, gas smell or someone hurt? Call 911 first.': ['Fuego, olor a gas o alguien herido? Llame primero al 911.', 'حريق أو رائحة غاز أو إصابة؟ اتصل بـ 911 أولًا.', '起火、煤气味或有人受伤？请先拨打 911。', '火災・ガス臭・けが人がいる場合は、まず 911 へ。', 'Cháy, mùi ga hoặc có người bị thương? Gọi 911 trước.', '화재, 가스 냄새, 부상자가 있나요? 먼저 911에 전화하세요.'],
'Jobs': ['Trabajos', 'الأعمال', '工程', '工事', 'Công việc', '공사'],
'1 open job': ['1 trabajo abierto', 'عمل واحد مفتوح', '1 个进行中的工程', '進行中の工事 1 件', '1 công việc đang mở', '진행 중 공사 1건'],
'{n} open jobs': ['{n} trabajos abiertos', '{n} أعمال مفتوحة', '{n} 个进行中的工程', '進行中の工事 {n} 件', '{n} công việc đang mở', '진행 중 공사 {n}건'],
'No open jobs': ['Sin trabajos abiertos', 'لا توجد أعمال مفتوحة', '没有进行中的工程', '進行中の工事はありません', 'Không có công việc đang mở', '진행 중인 공사 없음'],
'Maintenance plan': ['Plan de mantenimiento', 'خطة الصيانة', '维护计划', 'メンテナンス計画', 'Kế hoạch bảo trì', '유지관리 계획'],
'No answer from GrayCo yet. Check your signal and tap it again.': ['GrayCo aún no contesta. Revise su señal y toque otra vez.', 'لا رد من GrayCo بعد. تحقق من الإشارة واضغط مرة أخرى.', 'GrayCo 还没有响应。请检查信号后再点一次。', 'まだ応答がありません。電波を確認してもう一度タップしてください。', 'Chưa có phản hồi từ GrayCo. Kiểm tra sóng rồi chạm lại.', '아직 응답이 없습니다. 신호를 확인하고 다시 누르세요.'],
'Right now, day or night': ['Ahora mismo, de día o de noche', 'الآن، ليلًا أو نهارًا', '立即处理，不分昼夜', '今すぐ・昼夜対応', 'Ngay bây giờ, ngày hay đêm', '지금 바로, 밤낮 없이'],
'Within 24 to 48 hours': ['En 24 a 48 horas', 'خلال 24 إلى 48 ساعة', '24 至 48 小时内', '24〜48 時間以内', 'Trong 24 đến 48 giờ', '24~48시간 이내'],
'What is happening? (optional)': ['Qué está pasando? (opcional)', 'ماذا يحدث؟ (اختياري)', '发生了什么？（可选）', '状況（任意）', 'Chuyện gì đang xảy ra? (không bắt buộc)', '무슨 일인가요?(선택)'],
'e.g. Water coming through the ceiling in 3 units': ['p. ej. Entra agua por el techo en 3 unidades', 'مثال: ماء يتسرب من السقف في 3 وحدات', '例如：3 个单元天花板漏水', '例：3 戸で天井から水漏れ', 'vd: Nước chảy qua trần ở 3 căn', '예: 3세대 천장에서 물이 샘'],
'Service call': ['Pedir servicio', 'طلب خدمة', '报修', '修理の依頼', 'Gọi sửa chữa', '수리 요청'],
'What needs fixing?': ['Qué hay que arreglar?', 'ما الذي يحتاج إلى إصلاح؟', '需要修什么？', '何を修理しますか？', 'Cần sửa gì?', '무엇을 고칠까요?'],
'24 to 48 hours': ['24 a 48 horas', '24 إلى 48 ساعة', '24 至 48 小时', '24〜48 時間', '24 đến 48 giờ', '24~48시간'],
'This week': ['Esta semana', 'هذا الأسبوع', '本周', '今週', 'Tuần này', '이번 주'],
'Schedule it': ['Programarlo', 'حدّدوا موعدًا', '另约时间', '日程を調整', 'Hẹn lịch', '일정 잡기'],
'Send service call': ['Enviar servicio', 'إرسال طلب الخدمة', '发送报修', '修理を依頼する', 'Gửi yêu cầu sửa', '수리 요청 보내기'],
'Phone to reach you': ['Teléfono para llamarle', 'هاتف للتواصل معك', '联系电话', 'ご連絡先の電話', 'Số điện thoại liên hệ', '연락받을 전화'],
'e.g. AC not cooling, sink leaking, door will not lock': ['p. ej. El aire no enfría, fuga en el lavabo, la puerta no cierra', 'مثال: التكييف لا يبرّد، الحوض يسرّب، الباب لا يُقفل', '例如：空调不冷、水槽漏水、门锁不上', '例：エアコンが冷えない、流しの水漏れ、鍵がかからない', 'vd: máy lạnh không mát, bồn rửa rò, cửa không khóa được', '예: 에어컨이 안 시원함, 싱크대 누수, 문이 안 잠김'],
'Something else? 🔧 Service call': ['Otra cosa? 🔧 Pedir servicio', 'شيء آخر؟ 🔧 طلب خدمة', '其他问题？🔧 报修', 'その他は 🔧 修理の依頼', 'Việc khác? 🔧 Gọi sửa chữa', '다른 문제인가요? 🔧 수리 요청'],
'Big leak, tarp, tree or fire? 🚨 Emergency': ['Fuga grande, lona, árbol o fuego? 🚨 Emergencia', 'تسرّب كبير أو غطاء أو شجرة أو حريق؟ 🚨 طارئ', '大漏水、盖防水布、树木或火灾？🚨 紧急', '大きな水漏れ・シート・倒木・火災は 🚨 緊急', 'Rò lớn, che bạt, cây đổ hay cháy? 🚨 Khẩn cấp', '큰 누수, 방수포, 나무, 화재인가요? 🚨 긴급'],
'GrayCo has it': ['GrayCo ya lo tiene', 'GrayCo استلمته', 'GrayCo 已接手', 'GrayCo が受付済み', 'GrayCo đã nhận', 'GrayCo 접수됨'],
'Phone we call right now': ['Teléfono para llamarle ahora', 'رقم نتصل به الآن', '我们现在可拨打的电话', '今すぐおかけする電話番号', 'Số chúng tôi gọi ngay', '지금 바로 전화드릴 번호'],
'Send emergency now': ['Enviar emergencia ahora', 'أرسل الطارئ الآن', '立即发送紧急求助', '緊急連絡を送信', 'Gửi khẩn cấp ngay', '긴급 요청 보내기'],
'Or call us': ['O llámenos', 'أو اتصل بنا', '或致电我们', 'またはお電話', 'Hoặc gọi chúng tôi', '또는 전화'],
'GrayCo has been alerted.': ['GrayCo ya fue avisado.', 'تم تنبيه GrayCo.', '已通知 GrayCo。', 'GrayCo に通知しました。', 'GrayCo đã được báo.', 'GrayCo에 알렸습니다.'],
'Keep your phone close, we are calling you. This page shows when help is on the way.': ['Tenga su teléfono cerca, le vamos a llamar. Esta página le dice cuando la ayuda va en camino.', 'أبقِ هاتفك قريبًا، نحن نتصل بك. تُظهر هذه الصفحة متى تكون المساعدة في الطريق.', '请保持电话畅通，我们正在给您打电话。本页会显示救援何时出发。', 'お電話をお手元に。まもなくおかけします。出発するとこのページに表示されます。', 'Hãy để điện thoại bên cạnh, chúng tôi đang gọi. Trang này báo khi có người đang đến.', '전화를 가까이 두세요. 지금 전화드립니다. 출발하면 이 화면에 표시됩니다.'],
'Tap what it is.': ['Toque cuál es.', 'اضغط على نوع المشكلة.', '请点选问题类型。', '種類をタップしてください。', 'Chạm vào loại sự cố.', '문제 종류를 누르세요.'],
'Type a phone number we can call right now.': ['Escriba un teléfono al que podamos llamar ahora.', 'اكتب رقم هاتف نتصل به الآن.', '请输入我们现在可以拨打的电话。', '今すぐかけられる電話番号を入力してください。', 'Nhập số điện thoại chúng tôi gọi được ngay.', '지금 연락 가능한 전화번호를 입력하세요.'],
'Photos help, but send first if you are in a hurry.': ['Las fotos ayudan, pero envíe primero si tiene prisa.', 'الصور تفيد، لكن أرسل أولًا إن كنت مستعجلًا.', '照片有帮助，但如果着急请先发送。', '写真があると助かりますが、お急ぎなら先に送信してください。', 'Ảnh rất hữu ích, nhưng nếu gấp hãy gửi trước.', '사진이 도움이 되지만 급하면 먼저 보내세요.'],
'GrayCo is alerted': ['GrayCo está avisado', 'تم تنبيه GrayCo', '已通知 GrayCo', 'GrayCo に通知済み', 'Đã báo GrayCo', 'GrayCo에 알림'],
'Help is on the way': ['La ayuda va en camino', 'المساعدة في الطريق', '救援已在路上', '向かっています', 'Đang có người đến', '출동 중'],
'Colors & options': ['Colores y opciones', 'الألوان والخيارات', '颜色与选项', '色と仕様', 'Màu sắc và lựa chọn', '색상 및 옵션'],
'What each complex uses. Fill in what you know, or take a photo of the paint can or shingle label. We use it on every job there.': ['Lo que usa cada propiedad. Escriba lo que sepa, o tome una foto de la lata de pintura o la etiqueta. Lo usamos en cada trabajo.', 'ما يستخدمه كل مجمّع. املأ ما تعرفه، أو صوّر علبة الدهان أو ملصق القرميد. نستخدمه في كل عمل هناك.', '各小区使用的材料。填写您知道的，或拍下油漆罐、瓦片标签。我们在那里的每项工程都会使用。', '物件ごとの色と材料です。分かる範囲で入力するか、塗料缶や屋根材のラベルを撮影してください。その物件の工事で使います。', 'Vật liệu mỗi khu dùng. Điền những gì bạn biết, hoặc chụp thùng sơn hay nhãn ngói. Chúng tôi dùng cho mọi việc ở đó.', '단지별로 쓰는 색상과 자재입니다. 아는 것만 적거나 페인트통, 지붕재 라벨을 찍어 주세요. 그곳 모든 작업에 사용합니다.'],
'Brand, color, number…': ['Marca, color, número…', 'العلامة، اللون، الرقم…', '品牌、颜色、编号…', 'メーカー・色・番号…', 'Hãng, màu, số…', '브랜드, 색상, 번호…'],
'Add something else': ['Agregar otra cosa', 'أضف شيئًا آخر', '添加其他', 'その他を追加', 'Thêm mục khác', '기타 추가'],
'Add roof color, paint colors and more': ['Agregue color de techo, pinturas y más', 'أضف لون السقف وألوان الدهان والمزيد', '添加屋顶颜色、油漆颜色等', '屋根の色・塗装の色などを追加', 'Thêm màu mái, màu sơn và hơn nữa', '지붕 색, 페인트 색 등 추가'],
'First add your property, then its colors.': ['Primero agregue su propiedad, luego sus colores.', 'أضف عقارك أولًا ثم ألوانه.', '请先添加物业，再添加颜色。', '先に物件を追加してから色を登録してください。', 'Hãy thêm bất động sản trước, rồi đến màu.', '먼저 건물을 추가한 뒤 색상을 입력하세요.'],
'You have changes that are not saved. Tap Save first, or tap the other property again to leave them.': ['Tiene cambios sin guardar. Toque Guardar primero, o toque la otra propiedad otra vez para dejarlos.', 'لديك تغييرات غير محفوظة. اضغط حفظ أولًا، أو اضغط العقار الآخر مرة أخرى لتركها.', '您有未保存的更改。请先保存，或再点一次另一处物业放弃更改。', '保存していない変更があります。先に保存するか、別の物件をもう一度タップすると破棄されます。', 'Bạn có thay đổi chưa lưu. Chạm Lưu trước, hoặc chạm lại nơi khác để bỏ.', '저장하지 않은 변경이 있습니다. 먼저 저장하거나 다른 건물을 다시 누르면 버립니다.'],
'Saved, but a photo did not go. Try that photo again.': ['Guardado, pero una foto no se envió. Intente esa foto otra vez.', 'تم الحفظ، لكن صورة لم تُرسل. جرّبها مرة أخرى.', '已保存，但有一张照片未上传。请再试一次。', '保存しましたが、送れなかった写真があります。もう一度お試しください。', 'Đã lưu, nhưng một ảnh chưa gửi được. Hãy thử lại ảnh đó.', '저장했지만 사진 한 장이 전송되지 않았습니다. 다시 시도하세요.'],
'Your job schedule': ['Su calendario de trabajo', 'جدول عملك', '您的施工日程', '工事の予定', 'Lịch thi công của bạn', '공사 일정'],
'Sent {amt}': ['Enviada {amt}', 'أُرسلت {amt}', '已发送 {amt}', '送付済み {amt}', 'Đã gửi {amt}', '발송됨 {amt}'],
'Due {amt}': ['Por pagar {amt}', 'مستحق {amt}', '应付 {amt}', '未払い {amt}', 'Cần trả {amt}', '결제 예정 {amt}'],
'Approved {amt}': ['Aprobada {amt}', 'معتمدة {amt}', '已批准 {amt}', '承認済み {amt}', 'Đã duyệt {amt}', '승인됨 {amt}'],
'Type your password.': ['Escriba su contraseña.', 'اكتب كلمة المرور.', '请输入密码。', 'パスワードを入力してください。', 'Hãy nhập mật khẩu.', '비밀번호를 입력하세요.'],
'No password yet? Get a code instead': ['¿Todavía sin contraseña? Reciba un código', 'لا توجد كلمة مرور بعد؟ احصل على رمز', '还没有密码？改用验证码', 'パスワードがまだない方はコードで', 'Chưa có mật khẩu? Nhận mã', '비밀번호가 아직 없나요? 코드 받기'],
/* a message or an approval that did not go through (no signal) */
'Your message did not go through. Check your signal and tap Send again, or call GrayCo 901-585-0944.': ['Su mensaje no se envió. Revise su señal y toque Enviar otra vez, o llame a GrayCo 901-585-0944.', 'لم تُرسَل رسالتك. تحقّق من الإشارة واضغط «إرسال» مرة أخرى، أو اتصل بـ GrayCo على 901-585-0944.', '您的消息没有发出。请检查信号后再点一次“发送”，或致电 GrayCo 901-585-0944。', 'メッセージは送信されていません。電波を確認してもう一度「送信」を押すか、GrayCo（901-585-0944）へお電話ください。', 'Tin nhắn của bạn chưa được gửi. Hãy kiểm tra sóng rồi bấm Gửi lần nữa, hoặc gọi GrayCo 901-585-0944.', '메시지가 전송되지 않았습니다. 신호를 확인하고 다시 보내기를 누르거나 GrayCo 901-585-0944로 전화해 주세요.'],
'We could not load your messages. Check your signal — we keep trying.': ['No pudimos cargar sus mensajes. Revise su señal: seguimos intentando.', 'تعذّر تحميل رسائلك. تحقّق من الإشارة، وسنواصل المحاولة.', '无法加载您的消息。请检查信号，我们会继续尝试。', 'メッセージを読み込めませんでした。電波を確認してください。自動で再試行します。', 'Không tải được tin nhắn của bạn. Hãy kiểm tra sóng, chúng tôi vẫn đang thử lại.', '메시지를 불러오지 못했습니다. 신호를 확인해 주세요. 계속 다시 시도합니다.'],
'No signal — nothing was saved. Try again.': ['Sin señal: no se guardó nada. Intente otra vez.', 'لا توجد إشارة، ولم يُحفَظ شيء. حاول مرة أخرى.', '没有信号，未保存任何内容。请重试。', '電波がないため保存されていません。もう一度お試しください。', 'Không có sóng nên chưa lưu gì. Hãy thử lại.', '신호가 없어 저장되지 않았습니다. 다시 시도해 주세요.'],
'Not approved yet — no signal. Check your signal and tap Approve again.': ['Todavía no está aprobado: sin señal. Revise su señal y toque Aprobar otra vez.', 'لم تتم الموافقة بعد: لا توجد إشارة. تحقّق من الإشارة واضغط «موافقة» مرة أخرى.', '尚未批准：没有信号。请检查信号后再点一次“批准”。', '電波がないため、まだ承認されていません。電波を確認してもう一度承認を押してください。', 'Chưa duyệt được vì không có sóng. Hãy kiểm tra sóng rồi bấm duyệt lần nữa.', '신호가 없어 아직 승인되지 않았습니다. 신호를 확인하고 승인을 다시 눌러 주세요.'],
'Could not open it — check your signal and try again.': ['No se pudo abrir. Revise su señal e intente otra vez.', 'تعذّر فتحه. تحقّق من الإشارة وحاول مرة أخرى.', '无法打开。请检查信号后重试。', '開けませんでした。電波を確認してもう一度お試しください。', 'Không mở được. Hãy kiểm tra sóng rồi thử lại.', '열 수 없습니다. 신호를 확인하고 다시 시도해 주세요.'],
'No messages yet. Write to your Project Manager here.': ['Todavía no hay mensajes. Escríbale a su gerente de proyecto aquí.', 'لا توجد رسائل بعد. اكتب إلى مدير مشروعك هنا.', '还没有消息。可在这里给项目经理写信。', 'まだメッセージはありません。ここから担当者に書けます。', 'Chưa có tin nhắn. Hãy viết cho quản lý dự án tại đây.', '아직 메시지가 없습니다. 여기서 프로젝트 매니저에게 쓰세요.'],
'Message sent': ['Mensaje enviado', 'أُرسلت الرسالة', '消息已发送', 'メッセージを送信しました', 'Đã gửi tin nhắn', '메시지를 보냈습니다'],
'Type a message.': ['Escriba un mensaje.', 'اكتب رسالة.', '请输入消息。', 'メッセージを入力してください。', 'Hãy nhập tin nhắn.', '메시지를 입력하세요.'],
'Attach': ['Adjuntar', 'إرفاق', '附件', '添付', 'Đính kèm', '첨부'],
/* ── sign in ── */
'GrayCo Portal': ['Portal GrayCo', 'بوابة GrayCo', 'GrayCo 门户', 'GrayCo ポータル', 'Cổng GrayCo', 'GrayCo 포털'],
'Sign in with your e-mail (or mobile number) and password — or just open the link we sent you.': ['Entre con su correo (o número de celular) y contraseña — o abra el enlace que le enviamos.', 'سجّل الدخول ببريدك الإلكتروني (أو رقم جوالك) وكلمة المرور — أو افتح الرابط الذي أرسلناه إليك.', '用邮箱（或手机号）和密码登录——或直接打开我们发给您的链接。', 'メール（または携帯番号）とパスワードでログイン — または送られたリンクを開いてください。', 'Đăng nhập bằng email (hoặc số di động) và mật khẩu — hoặc mở liên kết chúng tôi đã gửi.', '이메일(또는 휴대폰 번호)과 비밀번호로 로그인하세요 — 또는 보내 드린 링크를 여세요.'],
'E-mail or mobile number': ['Correo o número de celular', 'البريد الإلكتروني أو رقم الجوال', '邮箱或手机号', 'メールまたは携帯番号', 'Email hoặc số di động', '이메일 또는 휴대폰 번호'],
'Password': ['Contraseña', 'كلمة المرور', '密码', 'パスワード', 'Mật khẩu', '비밀번호'],
'If what you typed matches our records, a code is on its way. We send only a few codes a day, so use the newest one you got. Nothing after 5 minutes? Call (901) 585-0944.': ['Si lo que escribió coincide con nuestros registros, va un código en camino. Solo enviamos unos pocos códigos al día, así que use el más reciente que recibió. ¿Nada después de 5 minutos? Llame al (901) 585-0944.', 'إذا كان ما كتبته مطابقًا لسجلاتنا، فهناك رمز في طريقه إليك. نرسل عددًا قليلًا فقط من الرموز يوميًا، لذا استخدم أحدث رمز وصلك. لم يصل شيء بعد 5 دقائق؟ اتصل على ‎(901) 585-0944.', '如果您输入的信息与我们的记录相符，验证码正在发送。我们每天只发送少量验证码，请使用您收到的最新一个。5 分钟后仍未收到？请致电 (901) 585-0944。', '入力内容が登録情報と一致していれば、コードをお送りしています。1日に送信できるコードは数回だけですので、最後に届いたものをお使いください。5分たっても届かない場合は (901) 585-0944 へお電話ください。', 'Nếu thông tin bạn nhập khớp với hồ sơ của chúng tôi, mã đang được gửi. Mỗi ngày chúng tôi chỉ gửi vài mã, vì vậy hãy dùng mã mới nhất bạn nhận được. Sau 5 phút vẫn chưa có? Gọi (901) 585-0944.', '입력하신 내용이 저희 기록과 일치하면 코드가 발송 중입니다. 하루에 몇 개의 코드만 보내므로 가장 최근에 받은 코드를 사용하세요. 5분이 지나도 오지 않으면 (901) 585-0944로 전화해 주세요.'],
'If what you typed matches our records, a code is on its way (a new sub account gets a "Choose a new password" link instead). Use the newest one you got. Nothing after 5 minutes? Call (901) 585-0944.': ['Si lo que escribió coincide con nuestros registros, va un código en camino (una cuenta nueva de subcontratista recibe un enlace para elegir una contraseña nueva). Use el más reciente que recibió. ¿Nada después de 5 minutos? Llame al (901) 585-0944.', 'إذا كان ما كتبته مطابقًا لسجلاتنا، فهناك رمز في طريقه إليك (حساب مقاول الباطن الجديد يصله رابط لاختيار كلمة مرور جديدة بدلًا منه). استخدم أحدث ما وصلك. لم يصل شيء بعد 5 دقائق؟ اتصل على ‎(901) 585-0944.', '如果您输入的信息与我们的记录相符，验证码正在发送（新的分包商账户会收到设置新密码的链接）。请使用您收到的最新一个。5 分钟后仍未收到？请致电 (901) 585-0944。', '入力内容が登録情報と一致していれば、コードをお送りしています（新しい下請業者アカウントには、新しいパスワードを設定するリンクをお送りします）。最後に届いたものをお使いください。5分たっても届かない場合は (901) 585-0944 へお電話ください。', 'Nếu thông tin bạn nhập khớp với hồ sơ của chúng tôi, mã đang được gửi (tài khoản nhà thầu phụ mới sẽ nhận liên kết để chọn mật khẩu mới). Hãy dùng mã mới nhất bạn nhận được. Sau 5 phút vẫn chưa có? Gọi (901) 585-0944.', '입력하신 내용이 저희 기록과 일치하면 코드가 발송 중입니다(새 하도급업체 계정에는 새 비밀번호를 정하는 링크를 보냅니다). 가장 최근에 받은 것을 사용하세요. 5분이 지나도 오지 않으면 (901) 585-0944로 전화해 주세요.'],
'Your project is already here. Type the job address (number and street).': ['Su proyecto ya está aquí. Escriba la dirección de la obra (número y calle).', 'مشروعك موجود هنا بالفعل. اكتب عنوان المشروع (الرقم والشارع).', '您的工程已在这里。请输入工程地址（门牌号和街道）。', 'あなたの工事はすでに登録されています。工事先の住所（番地と通り）を入力してください。', 'Công trình của bạn đã có ở đây. Nhập địa chỉ công trình (số nhà và tên đường).', '공사 정보가 이미 등록되어 있습니다. 공사 주소(번지와 도로명)를 입력하세요.'],
'Last 4 digits of the phone number we have for you': ['Los últimos 4 dígitos del teléfono que tenemos de usted', 'آخر 4 أرقام من رقم الهاتف المسجّل لدينا', '我们登记的您电话号码的后 4 位', 'ご登録の電話番号の下4桁', '4 số cuối của số điện thoại chúng tôi có', '등록된 전화번호의 마지막 4자리'],
'Send me a code instead': ['Mejor envíenme un código', 'أرسل لي رمزًا بدلًا من ذلك', '改为给我发验证码', '代わりにコードを送る', 'Gửi mã cho tôi thay vào đó', '대신 코드 받기'],
'Type the address first.': ['Escriba la dirección.', 'اكتب العنوان أولًا.', '请先输入地址。', '先に住所を入力してください。', 'Hãy nhập địa chỉ trước.', '먼저 주소를 입력하세요.'],
'Type the address and 4 digits.': ['Escriba la dirección y 4 dígitos.', 'اكتب العنوان و4 أرقام.', '请输入地址和 4 位数字。', '住所と4桁の数字を入力してください。', 'Hãy nhập địa chỉ và 4 số.', '주소와 숫자 4자리를 입력하세요.'],
'Job address': ['Dirección de la obra', 'عنوان المشروع', '工程地址', '工事先の住所', 'Địa chỉ công trình', '공사 주소'],
'To keep your project safe, we need a 6-digit code first. Sign out, sign in again, and type the code we send you.': ['Para proteger su proyecto, primero necesitamos un código de 6 dígitos. Cierre la sesión, entre otra vez y escriba el código que le enviamos.', 'لحماية مشروعك، نحتاج أولًا إلى رمز من 6 أرقام. سجّل الخروج، ثم سجّل الدخول من جديد واكتب الرمز الذي نرسله إليك.', '为保护您的工程，我们需要先核对 6 位验证码。请退出登录，重新登录，然后输入我们发给您的验证码。', '工事を守るため、先に6桁のコードが必要です。ログアウトしてもう一度ログインし、お送りするコードを入力してください。', 'Để bảo vệ công trình của bạn, trước hết chúng tôi cần mã 6 số. Hãy đăng xuất, đăng nhập lại và nhập mã chúng tôi gửi cho bạn.', '공사를 안전하게 지키기 위해 먼저 6자리 코드가 필요합니다. 로그아웃하고 다시 로그인한 다음 보내 드린 코드를 입력하세요.'],
'One more step': ['Un paso más', 'خطوة واحدة أخرى', '还差一步', 'あと一歩です', 'Còn một bước nữa', '한 단계 더 남았습니다'],
'Already have your own password? Go back and type that one.': ['¿Ya tiene su propia contraseña? Regrese y escriba esa.', 'لديك كلمة مرور خاصة بالفعل؟ ارجع واكتبها.', '已经有自己的密码？请返回并输入该密码。', 'すでにご自分のパスワードをお持ちですか？戻ってそのパスワードを入力してください。', 'Đã có mật khẩu riêng? Hãy quay lại và nhập mật khẩu đó.', '이미 나만의 비밀번호가 있으신가요? 돌아가서 그 비밀번호를 입력하세요.'],
'No code after a few minutes? Open the link we sent you, or call the office: {name}': ['¿No llega el código en unos minutos? Abra el enlace que le enviamos o llame a la oficina: {name}', 'لم يصل الرمز بعد بضع دقائق؟ افتح الرابط الذي أرسلناه إليك، أو اتصل بالمكتب: {name}', '几分钟后仍未收到验证码？请打开我们发给您的链接，或致电办公室：{name}', '数分たってもコードが届かない場合は、お送りしたリンクを開くか、事務所へお電話ください：{name}', 'Vài phút sau vẫn chưa có mã? Hãy mở liên kết chúng tôi đã gửi, hoặc gọi văn phòng: {name}', '몇 분이 지나도 코드가 오지 않나요? 보내 드린 링크를 열거나 사무실로 전화하세요: {name}'],
'No more codes can be sent today. The last code still works for 10 minutes after it was sent. Or open the link we sent you, or call the office: 901-585-0944.': ['Hoy ya no se pueden enviar más códigos. El último código sirve 10 minutos desde que se envió. O abra el enlace que le enviamos, o llame a la oficina: 901-585-0944.', 'لا يمكن إرسال المزيد من الرموز اليوم. آخر رمز يبقى صالحًا لمدة 10 دقائق من وقت إرساله. أو افتح الرابط الذي أرسلناه إليك، أو اتصل بالمكتب: 901-585-0944.', '今天不能再发送验证码了。最后一个验证码在发送后 10 分钟内仍有效。您也可以打开我们发给您的链接，或致电办公室：901-585-0944。', '本日はこれ以上コードを送信できません。最後のコードは送信から10分間有効です。お送りしたリンクを開くか、事務所（901-585-0944）へお電話ください。', 'Hôm nay không thể gửi thêm mã. Mã cuối cùng vẫn dùng được trong 10 phút kể từ khi gửi. Hoặc mở liên kết chúng tôi đã gửi, hoặc gọi văn phòng: 901-585-0944.', '오늘은 더 이상 코드를 보낼 수 없습니다. 마지막 코드는 전송 후 10분 동안 사용할 수 있습니다. 보내 드린 링크를 열거나 사무실(901-585-0944)로 전화해 주세요.'],
'No new code was sent: that is enough for one hour. The last code still works for 10 minutes after it was sent. Please wait an hour and ask again, or open the link we sent you, or call the office: 901-585-0944.': ['No se envió otro código: ya son suficientes por una hora. El último código sirve 10 minutos desde que se envió. Espere una hora y pídalo de nuevo, o abra el enlace que le enviamos, o llame a la oficina: 901-585-0944.', 'لم يُرسل رمز جديد: هذا يكفي لساعة واحدة. آخر رمز يبقى صالحًا لمدة 10 دقائق من وقت إرساله. انتظر ساعة ثم اطلب مرة أخرى، أو افتح الرابط الذي أرسلناه إليك، أو اتصل بالمكتب: 901-585-0944.', '没有发送新的验证码：一小时内的次数已用完。最后一个验证码在发送后 10 分钟内仍有效。请等一小时后再试，或打开我们发给您的链接，或致电办公室：901-585-0944。', '新しいコードは送信されませんでした。1時間の上限に達しました。最後のコードは送信から10分間有効です。1時間後にもう一度お試しいただくか、お送りしたリンクを開くか、事務所（901-585-0944）へお電話ください。', 'Chưa gửi mã mới: đã đủ số mã trong một giờ. Mã cuối cùng vẫn dùng được trong 10 phút kể từ khi gửi. Vui lòng đợi một giờ rồi yêu cầu lại, hoặc mở liên kết chúng tôi đã gửi, hoặc gọi văn phòng: 901-585-0944.', '새 코드를 보내지 않았습니다. 한 시간 동안 보낼 수 있는 횟수를 모두 사용했습니다. 마지막 코드는 전송 후 10분 동안 사용할 수 있습니다. 한 시간 후에 다시 요청하거나, 보내 드린 링크를 열거나, 사무실(901-585-0944)로 전화해 주세요.'],
'Sign in': ['Entrar', 'تسجيل الدخول', '登录', 'ログイン', 'Đăng nhập', '로그인'],
'Forgot password?': ['¿Olvidó la contraseña?', 'نسيت كلمة المرور؟', '忘记密码？', 'パスワードをお忘れですか？', 'Quên mật khẩu?', '비밀번호를 잊으셨나요?'],
'Forgot password? E-mail me a code': ['¿Olvidó la contraseña? Envíenme un código', 'نسيت كلمة المرور؟ أرسل لي رمزًا بالبريد', '忘记密码？给我发验证码', 'パスワードを忘れた場合：コードをメールで受け取る', 'Quên mật khẩu? Gửi mã qua email', '비밀번호를 잊으셨나요? 이메일로 코드 받기'],
'or': ['o', 'أو', '或', 'または', 'hoặc', '또는'],
'Sign in with your address': ['Entrar con su dirección', 'سجّل الدخول بعنوانك', '用您的地址登录', 'ご住所でログイン', 'Đăng nhập bằng địa chỉ của bạn', '주소로 로그인'],
'Sign in with your job address': ['Entrar con la dirección de su obra', 'سجّل الدخول بعنوان مشروعك', '用工程地址登录', '工事先の住所でログイン', 'Đăng nhập bằng địa chỉ công trình', '공사 주소로 로그인'],
'New here? Sign up': ['¿Primera vez? Regístrese', 'جديد هنا؟ أنشئ حسابًا', '第一次来？注册', '初めての方：登録', 'Lần đầu? Đăng ký', '처음이신가요? 가입하기'],
'New subcontractor? Create your account': ['¿Subcontratista nuevo? Cree su cuenta', 'مقاول باطن جديد؟ أنشئ حسابك', '新分包商？创建账户', '新しい協力業者の方：アカウント作成', 'Nhà thầu phụ mới? Tạo tài khoản', '새 협력업체이신가요? 계정 만들기'],
'By signing in you agree to the': ['Al entrar, usted acepta los', 'بتسجيل الدخول فإنك توافق على', '登录即表示您同意', 'ログインすると、次に同意したことになります：', 'Khi đăng nhập, bạn đồng ý với', '로그인하면 다음에 동의하게 됩니다:'],
'. Documents may be signed electronically after you agree to the': ['. Los documentos se pueden firmar electrónicamente después de aceptar el', '. يمكن توقيع المستندات إلكترونيًا بعد موافقتك على', '。同意以下内容后，可以电子方式签署文件：', '。次に同意すると、書類に電子署名できます：', '. Có thể ký tài liệu điện tử sau khi bạn đồng ý với', '. 다음에 동의하면 문서에 전자 서명할 수 있습니다:'],
'Send me a code': ['Enviarme un código', 'أرسل لي رمزًا', '给我发验证码', 'コードを送る', 'Gửi mã cho tôi', '코드 받기'],
'We send a 6-digit code to the e-mail we have for you (texting is coming soon). It works for 10 minutes.': ['Enviamos un código de 6 dígitos al correo que tenemos de usted (los mensajes de texto llegarán pronto). Sirve por 10 minutos.', 'نرسل رمزًا من 6 أرقام إلى بريدك المسجّل لدينا (الرسائل النصية قريبًا). صالح لمدة 10 دقائق.', '我们会向您登记的邮箱发送 6 位验证码（短信即将开通），10 分钟内有效。', '登録のメールに6桁のコードをお送りします（ショートメールは近日対応）。10分間有効です。', 'Chúng tôi gửi mã 6 số tới email của bạn (sắp có tin nhắn). Mã dùng được trong 10 phút.', '등록된 이메일로 6자리 코드를 보냅니다(문자는 곧 지원). 10분간 유효합니다.'],
'6-digit code': ['Código de 6 dígitos', 'رمز من 6 أرقام', '6 位验证码', '6桁のコード', 'Mã 6 số', '6자리 코드'],
'Use a different e-mail or number': ['Usar otro correo o número', 'استخدم بريدًا أو رقمًا آخر', '使用其他邮箱或号码', '別のメールや番号を使う', 'Dùng email hoặc số khác', '다른 이메일 또는 번호 사용'],
'Send a new code': ['Enviar un código nuevo', 'أرسل رمزًا جديدًا', '重新发送验证码', '新しいコードを送る', 'Gửi mã mới', '새 코드 받기'],
'That code is not right or has run out. Ask for a new one.': ['Ese código no es correcto o ya venció. Pida uno nuevo.', 'هذا الرمز غير صحيح أو انتهت صلاحيته. اطلب رمزًا جديدًا.', '验证码不正确或已过期，请重新获取。', 'コードが違うか期限切れです。新しいコードを請求してください。', 'Mã không đúng hoặc đã hết hạn. Hãy xin mã mới.', '코드가 틀렸거나 만료되었습니다. 새 코드를 요청하세요.'],
'Too many tries. Wait a few minutes.': ['Demasiados intentos. Espere unos minutos.', 'محاولات كثيرة. انتظر بضع دقائق.', '尝试次数过多，请稍等几分钟。', '試行回数が多すぎます。数分お待ちください。', 'Thử quá nhiều lần. Hãy đợi vài phút.', '시도 횟수가 너무 많습니다. 몇 분 기다려 주세요.'],
'Enter your e-mail or mobile number.': ['Escriba su correo o número de celular.', 'أدخل بريدك الإلكتروني أو رقم جوالك.', '请输入邮箱或手机号。', 'メールまたは携帯番号を入力してください。', 'Nhập email hoặc số di động.', '이메일 또는 휴대폰 번호를 입력하세요.'],
'Your projects': ['Sus proyectos', 'مشاريعك', '您的项目', 'あなたのプロジェクト', 'Các dự án của bạn', '내 프로젝트'],
'Pick a project to open it.': ['Escoja un proyecto para abrirlo.', 'اختر مشروعًا لفتحه.', '选择一个项目打开。', '開くプロジェクトを選んでください。', 'Chọn một dự án để mở.', '열 프로젝트를 선택하세요.'],
'Confirm this phone': ['Confirme este teléfono', 'أكّد هذا الهاتف', '确认这部手机', 'このスマホを確認', 'Xác nhận điện thoại này', '이 휴대폰 확인'],
'The first time this link opens on a new phone or computer, we send a 6-digit code to {name}.': ['La primera vez que este enlace se abre en un teléfono o computadora nueva, enviamos un código de 6 dígitos a {name}.', 'عند فتح هذا الرابط لأول مرة على هاتف أو حاسوب جديد، نرسل رمزًا من 6 أرقام إلى {name}.', '此链接首次在新手机或电脑上打开时，我们会向 {name} 发送 6 位验证码。', '新しいスマホやパソコンで初めてこのリンクを開くと、{name} に6桁のコードをお送りします。', 'Lần đầu mở liên kết trên điện thoại hoặc máy tính mới, chúng tôi gửi mã 6 số tới {name}.', '새 휴대폰이나 컴퓨터에서 처음 이 링크를 열면 {name}(으)로 6자리 코드를 보냅니다.'],
'Send the code': ['Enviar el código', 'أرسل الرمز', '发送验证码', 'コードを送る', 'Gửi mã', '코드 보내기'],
'This phone is remembered after that.': ['Después, este teléfono queda recordado.', 'بعد ذلك يُحفظ هذا الهاتف.', '之后这部手机会被记住。', 'その後はこのスマホが記憶されます。', 'Sau đó điện thoại này sẽ được ghi nhớ.', '그 후에는 이 휴대폰이 기억됩니다.'],
'This link is not active — call GrayCo {name}': ['Este enlace no está activo — llame a GrayCo {name}', 'هذا الرابط غير نشط — اتصل بـ GrayCo على {name}', '此链接已失效——请致电 GrayCo {name}', 'このリンクは無効です — GrayCo（{name}）へお電話ください', 'Liên kết này không còn hiệu lực — gọi GrayCo {name}', '이 링크는 사용할 수 없습니다 — GrayCo {name}로 전화하세요'],
'We could not load your job just now. Check your signal and try again, or call GrayCo {name}.': ['No pudimos cargar su trabajo. Revise su señal e intente otra vez, o llame a GrayCo {name}.', 'تعذّر تحميل مشروعك الآن. تحقّق من الاتصال وحاول مجددًا، أو اتصل بـ GrayCo على {name}.', '暂时无法加载您的工程。请检查网络后重试，或致电 GrayCo {name}。', '工事情報を読み込めませんでした。電波を確認してもう一度お試しいただくか、GrayCo（{name}）へお電話ください。', 'Chưa tải được công trình. Kiểm tra sóng rồi thử lại, hoặc gọi GrayCo {name}.', '공사 정보를 불러오지 못했습니다. 신호를 확인하고 다시 시도하시거나 GrayCo {name}로 전화하세요.'],
'All projects': ['Todos los proyectos', 'كل المشاريع', '全部项目', 'すべてのプロジェクト', 'Tất cả dự án', '모든 프로젝트'],
'E-mail me a reset link': ['Envíenme un enlace para cambiarla', 'أرسل لي رابط إعادة التعيين', '给我发重置链接', '再設定リンクをメールで受け取る', 'Gửi liên kết đặt lại qua email', '재설정 링크 이메일로 받기'],
'Back to sign in': ['Volver a entrar', 'العودة لتسجيل الدخول', '返回登录', 'ログインに戻る', 'Quay lại đăng nhập', '로그인으로 돌아가기'],
'Make your own password': ['Cree su propia contraseña', 'أنشئ كلمة مرور خاصة بك', '设置自己的密码', '自分のパスワードを作る', 'Tạo mật khẩu riêng', '나만의 비밀번호 만들기'],
'You signed in with your starter password. You can pick your own password (8 or more characters) — or keep using the starter one.': ['Entró con su contraseña inicial. Puede escoger su propia contraseña (8 caracteres o más) — o seguir usando la inicial.', 'سجّلت الدخول بكلمة المرور المبدئية. يمكنك اختيار كلمة مرور خاصة (8 أحرف أو أكثر) — أو الاستمرار بالمبدئية.', '您用初始密码登录。可以设置自己的密码（至少 8 个字符）——也可以继续用初始密码。', '初期パスワードでログインしました。自分のパスワード（8文字以上）に変えるか、そのまま使い続けられます。', 'Bạn đăng nhập bằng mật khẩu ban đầu. Có thể đặt mật khẩu riêng (8 ký tự trở lên) — hoặc tiếp tục dùng mật khẩu cũ.', '초기 비밀번호로 로그인하셨습니다. 나만의 비밀번호(8자 이상)로 바꾸거나 그대로 쓰실 수 있습니다.'],
'New password': ['Contraseña nueva', 'كلمة مرور جديدة', '新密码', '新しいパスワード', 'Mật khẩu mới', '새 비밀번호'],
'Save password': ['Guardar contraseña', 'احفظ كلمة المرور', '保存密码', 'パスワードを保存', 'Lưu mật khẩu', '비밀번호 저장'],
'Your password is saved.': ['Su contraseña quedó guardada.', 'تم حفظ كلمة المرور.', '密码已保存。', 'パスワードを保存しました。', 'Đã lưu mật khẩu.', '비밀번호가 저장되었습니다.'],
'Set your own password': ['Cree su propia contraseña', 'عيّن كلمة مرور خاصة بك', '设置您自己的密码', '自分のパスワードを設定', 'Đặt mật khẩu riêng', '나만의 비밀번호 설정'],
'You signed in with the starting password GrayCo gave you. Before you go on, pick your own password — 8 or more characters, not your first name. You will use it from now on.': ['Entró con la contraseña inicial que le dio GrayCo. Antes de seguir, escoja su propia contraseña — 8 caracteres o más, que no sea su nombre. La usará de ahora en adelante.', 'سجّلت الدخول بكلمة المرور المبدئية من GrayCo. قبل المتابعة، اختر كلمة مرور خاصة — 8 أحرف أو أكثر، وليست اسمك الأول. ستستخدمها من الآن فصاعدًا.', '您用 GrayCo 提供的初始密码登录。继续之前，请设置自己的密码——至少 8 个字符，不能是您的名字。以后都用这个密码。', 'GrayCo の初期パスワードでログインしました。続ける前に、自分のパスワード（8文字以上、お名前以外）を設定してください。今後はそれを使います。', 'Bạn đăng nhập bằng mật khẩu ban đầu GrayCo cấp. Trước khi tiếp tục, hãy đặt mật khẩu riêng — 8 ký tự trở lên, không phải tên bạn. Từ nay bạn sẽ dùng mật khẩu này.', 'GrayCo가 드린 초기 비밀번호로 로그인하셨습니다. 계속하기 전에 나만의 비밀번호(8자 이상, 이름 제외)를 정해 주세요. 앞으로 이 비밀번호를 사용합니다.'],
'Type it again': ['Escríbala otra vez', 'اكتبها مرة أخرى', '再输入一次', 'もう一度入力', 'Nhập lại', '다시 입력'],
'Save and continue': ['Guardar y continuar', 'احفظ وتابع', '保存并继续', '保存して続ける', 'Lưu và tiếp tục', '저장하고 계속'],
'Use at least 8 characters.': ['Use al menos 8 caracteres.', 'استخدم 8 أحرف على الأقل.', '至少使用 8 个字符。', '8文字以上にしてください。', 'Dùng ít nhất 8 ký tự.', '8자 이상 입력하세요.'],
'The two passwords do not match.': ['Las dos contraseñas no coinciden.', 'كلمتا المرور غير متطابقتين.', '两次输入的密码不一致。', '2つのパスワードが一致しません。', 'Hai mật khẩu không khớp.', '두 비밀번호가 일치하지 않습니다.'],
'Pick a password that is not the starting one (not your first name).': ['Escoja una contraseña distinta de la inicial (que no sea su nombre).', 'اختر كلمة مرور غير المبدئية (ليست اسمك الأول).', '请设置与初始密码不同的密码（不能是您的名字）。', '初期パスワード（お名前）以外にしてください。', 'Chọn mật khẩu khác mật khẩu ban đầu (không phải tên bạn).', '초기 비밀번호(이름)가 아닌 비밀번호를 정하세요.'],
"We can't reach GrayCo right now. You are still signed in — this page keeps trying by itself.": ['No podemos comunicarnos con GrayCo ahora. Usted sigue con su sesión iniciada — esta página lo sigue intentando sola.', 'تعذّر الاتصال بـ GrayCo الآن. ما زلت مسجّل الدخول — ستواصل هذه الصفحة المحاولة تلقائيًا.', '暂时连不上 GrayCo。您仍处于登录状态——页面会自动重试。', '今は GrayCo につながりません。ログインしたままです — このページが自動で再試行します。', 'Hiện không kết nối được GrayCo. Bạn vẫn đang đăng nhập — trang sẽ tự thử lại.', '지금은 GrayCo에 연결할 수 없습니다. 로그인은 유지됩니다 — 페이지가 자동으로 다시 시도합니다.'],
'Language: {name}': ['Idioma: {name}', 'اللغة: {name}', '语言：{name}', '言語：{name}', 'Ngôn ngữ: {name}', '언어: {name}'],
'Sign up for the GrayCo Portal': ['Regístrese en el Portal GrayCo', 'أنشئ حسابًا في بوابة GrayCo', '注册 GrayCo 门户', 'GrayCo ポータルに登録', 'Đăng ký Cổng GrayCo', 'GrayCo 포털 가입'],
'I am a:': ['Soy:', 'أنا:', '我是：', '私は：', 'Tôi là:', '저는:'],
'Customer': ['Cliente', 'عميل', '客户', 'お客様', 'Khách hàng', '고객'],
'Subcontractor': ['Subcontratista', 'مقاول باطن', '分包商', '協力業者', 'Nhà thầu phụ', '협력업체'],
'Supplier': ['Proveedor', 'مورّد', '供应商', '資材業者', 'Nhà cung cấp', '자재 공급업체'],
'I already have an account — sign in': ['Ya tengo una cuenta — entrar', 'لدي حساب بالفعل — سجّل الدخول', '我已有账户——登录', 'アカウントがあります — ログイン', 'Tôi đã có tài khoản — đăng nhập', '이미 계정이 있습니다 — 로그인'],
/* ── the app (home screen) steps ── */
'Use GrayCo Portal like an app': ['Use el Portal GrayCo como una app', 'استخدم بوابة GrayCo كتطبيق', '像应用一样使用 GrayCo 门户', 'GrayCo ポータルをアプリのように使う', 'Dùng Cổng GrayCo như một ứng dụng', 'GrayCo 포털을 앱처럼 사용하기'],
"Add it to your phone's home screen — then it opens with one tap, like an app. Nothing to download from a store.": ['Agréguelo a la pantalla de inicio — así se abre con un toque, como una app. No hay que descargar nada de una tienda.', 'أضفها إلى الشاشة الرئيسية لهاتفك — فتُفتح بنقرة واحدة كتطبيق. لا حاجة لتنزيل شيء من المتجر.', '把它添加到手机主屏幕——点一下就能打开，像应用一样。无需从应用商店下载。', 'スマホのホーム画面に追加すると、アプリのようにワンタップで開きます。ストアからのダウンロードは不要です。', 'Thêm vào màn hình chính — mở bằng một chạm như ứng dụng. Không cần tải từ cửa hàng.', '휴대폰 홈 화면에 추가하면 앱처럼 한 번에 열립니다. 스토어에서 받을 필요가 없습니다.'],
'Android': ['Android', 'Android', 'Android', 'Android', 'Android', 'Android'],
'Your phone': ['Su teléfono', 'هاتفك', '您的手机', 'お使いのスマホ', 'Điện thoại của bạn', '내 휴대폰'],
'Open this page in': ['Abra esta página en', 'افتح هذه الصفحة في', '用以下浏览器打开此页面：', 'このページを次で開く：', 'Mở trang này bằng', '이 페이지를 다음에서 여세요:'],
'Chrome': ['Chrome', 'Chrome', 'Chrome', 'Chrome', 'Chrome', 'Chrome'],
'Safari': ['Safari', 'Safari', 'Safari', 'Safari', 'Safari', 'Safari'],
'Tap the': ['Toque el', 'اضغط على', '点按', 'タップ：', 'Chạm vào', '누르기:'],
'menu (top right).': ['menú (arriba a la derecha).', 'القائمة (أعلى اليمين).', '菜单（右上角）。', 'メニュー（右上）。', 'menu (góc trên bên phải).', '메뉴(오른쪽 위).'],
'Tap': ['Toque', 'اضغط', '点按', 'タップ', 'Chạm', '누르기'],
'Install app': ['Instalar app', 'تثبيت التطبيق', '安装应用', 'アプリをインストール', 'Cài đặt ứng dụng', '앱 설치'],
'(or': ['(o', '(أو', '（或', '（または', '(hoặc', '(또는'],
'Add to Home screen': ['Agregar a la pantalla de inicio', 'إضافة إلى الشاشة الرئيسية', '添加到主屏幕', 'ホーム画面に追加', 'Thêm vào màn hình chính', '홈 화면에 추가'],
'Add to Home Screen': ['Agregar a inicio', 'إضافة إلى الشاشة الرئيسية', '添加到主屏幕', 'ホーム画面に追加', 'Thêm vào MH chính', '홈 화면에 추가'],
'Install': ['Instalar', 'تثبيت', '安装', 'インストール', 'Cài đặt', '설치'],
'. Done!': ['. ¡Listo!', '. تم!', '。完成！', '。完了！', '. Xong!', '. 완료!'],
'iPhone / iPad': ['iPhone / iPad', 'iPhone / iPad', 'iPhone / iPad', 'iPhone / iPad', 'iPhone / iPad', 'iPhone / iPad'],
'Share': ['Compartir', 'مشاركة', '分享', '共有', 'Chia sẻ', '공유'],
'□↑ (at the bottom of Safari).': ['□↑ (abajo en Safari).', '□↑ (أسفل Safari).', '□↑（Safari 底部）。', '□↑（Safari の下部）。', '□↑ (ở cuối Safari).', '□↑(Safari 하단).'],
'Scroll down and tap': ['Baje y toque', 'مرّر لأسفل واضغط', '向下滚动并点按', '下にスクロールしてタップ：', 'Cuộn xuống và chạm', '아래로 내려 누르기:'],
'Add': ['Agregar', 'إضافة', '添加', '追加', 'Thêm', '추가'],
'(top right). Done!': ['(arriba a la derecha). ¡Listo!', '(أعلى اليمين). تم!', '（右上角）。完成！', '（右上）。完了！', '(góc trên bên phải). Xong!', '(오른쪽 위). 완료!'],
'Then open GrayCo from your home screen — it opens signed in.': ['Luego abra GrayCo desde la pantalla de inicio — se abre con su sesión iniciada.', 'ثم افتح GrayCo من الشاشة الرئيسية — سيفتح وأنت مسجّل الدخول.', '之后从主屏幕打开 GrayCo——会保持登录状态。', 'あとはホーム画面から GrayCo を開くだけ — ログインしたまま開きます。', 'Rồi mở GrayCo từ màn hình chính — đã đăng nhập sẵn.', '이제 홈 화면에서 GrayCo를 여세요 — 로그인된 상태로 열립니다.'],
'How to add GrayCo Portal to your home screen': ['Cómo agregar el Portal GrayCo a la pantalla de inicio', 'طريقة إضافة بوابة GrayCo إلى الشاشة الرئيسية', '如何把 GrayCo 门户添加到主屏幕', 'GrayCo ポータルをホーム画面に追加する方法', 'Cách thêm Cổng GrayCo vào màn hình chính', 'GrayCo 포털을 홈 화면에 추가하는 방법'],
/* ── request a change / new project ── */
'For this job. Tell us what you would like changed; we will look at it and, if it changes the work, send you a change order to sign.': ['Para este trabajo. Díganos qué quiere cambiar; lo revisaremos y, si cambia el trabajo, le enviaremos una orden de cambio para firmar.', 'لهذا المشروع. أخبرنا بما تريد تغييره؛ سنراجعه، وإن غيّر العمل نرسل لك أمر تغيير للتوقيع.', '针对此工程。告诉我们您想改什么；我们会查看，如影响工程会发给您变更单签署。', 'この工事について。変更したい内容をお知らせください。確認のうえ、工事内容が変わる場合は変更注文書をお送りします。', 'Cho công trình này. Cho chúng tôi biết bạn muốn đổi gì; chúng tôi sẽ xem và, nếu thay đổi công việc, gửi lệnh thay đổi để bạn ký.', '이 공사에 대한 요청입니다. 바꾸고 싶은 내용을 알려 주시면 검토 후, 공사 내용이 바뀌면 서명할 변경 주문서를 보내 드립니다.'],
'What do you want changed?': ['¿Qué quiere cambiar?', 'ماذا تريد أن تغيّر؟', '您想改什么？', '何を変更したいですか？', 'Bạn muốn thay đổi gì?', '무엇을 바꾸고 싶으신가요?'],
'What would you like changed?': ['¿Qué le gustaría cambiar?', 'ما الذي تودّ تغييره؟', '您希望修改什么？', 'どこを変更したいですか？', 'Bạn muốn thay đổi điều gì?', '무엇을 바꾸고 싶으신가요?'],
'Where in the home?': ['¿En qué parte de la casa?', 'أين في المنزل؟', '在房子的哪个位置？', '家のどの場所ですか？', 'Ở đâu trong nhà?', '집의 어느 곳인가요?'],
'(optional)': ['(opcional)', '(اختياري)', '（可选）', '（任意）', '(không bắt buộc)', '(선택)'],
'Photos or files': ['Fotos o archivos', 'صور أو ملفات', '照片或文件', '写真やファイル', 'Hình hoặc tệp', '사진 또는 파일'],
'Add photos or a PDF': ['Agregar fotos o un PDF', 'أضف صورًا أو ملف PDF', '添加照片或 PDF', '写真や PDF を追加', 'Thêm hình hoặc PDF', '사진 또는 PDF 추가'],
'Up to 4, 4 MB each (big photos are made smaller for you).': ['Hasta 4, de 4 MB cada uno (las fotos grandes se achican solas).', 'حتى 4 ملفات، 4 ميغابايت لكل منها (نصغّر الصور الكبيرة تلقائيًا).', '最多 4 个，每个 4 MB（大照片会自动压缩）。', '4つまで、各 4 MB（大きな写真は自動で小さくします）。', 'Tối đa 4 tệp, mỗi tệp 4 MB (hình lớn sẽ tự thu nhỏ).', '최대 4개, 각 4MB(큰 사진은 자동으로 줄여 드립니다).'],
'How soon?': ['¿Qué tan pronto?', 'متى تحتاجه؟', '多快需要？', 'いつまでに？', 'Cần gấp không?', '얼마나 빨리?'],
'Normal': ['Normal', 'عادي', '一般', '通常', 'Bình thường', '보통'],
'Soon': ['Pronto', 'قريبًا', '尽快', 'なるべく早く', 'Sớm', '빨리'],
'Emergency': ['Emergencia', 'طارئ', '紧急', '緊急', 'Khẩn cấp', '긴급'],
'Best way to reach you': ['La mejor forma de contactarlo', 'أفضل طريقة للتواصل معك', '最佳联系方式', 'ご希望の連絡方法', 'Cách liên lạc tốt nhất', '연락 받기 좋은 방법'],
'Best time, or a different number / e-mail (optional)': ['La mejor hora, u otro número / correo (opcional)', 'أفضل وقت، أو رقم / بريد آخر (اختياري)', '方便的时间，或其他号码 / 邮箱（可选）', 'ご都合のよい時間、別の番号・メール（任意）', 'Giờ thuận tiện, hoặc số / email khác (không bắt buộc)', '편한 시간, 또는 다른 번호/이메일(선택)'],
'Send my request': ['Enviar mi solicitud', 'أرسل طلبي', '提交申请', '依頼を送る', 'Gửi yêu cầu', '요청 보내기'],
'No prices or dates are promised here — your request goes to your GrayCo team. {n} requests left today.': ['Aquí no se prometen precios ni fechas — su solicitud va a su equipo de GrayCo. Le quedan {n} solicitudes hoy.', 'لا نَعِد هنا بأسعار أو مواعيد — يصل طلبك إلى فريقك في GrayCo. متبقٍّ اليوم {n} طلبات.', '这里不承诺价格或日期——您的申请会交给 GrayCo 团队。今天还可提交 {n} 次。', 'ここで価格や日程はお約束しません — 依頼は GrayCo のチームに届きます。本日あと {n} 件送れます。', 'Không hứa giá hay ngày ở đây — yêu cầu sẽ đến đội GrayCo. Hôm nay còn {n} yêu cầu.', '여기서는 가격이나 날짜를 약속하지 않습니다 — 요청은 GrayCo 팀에 전달됩니다. 오늘 {n}건 더 보낼 수 있습니다.'],
'e.g. upstairs hall bathroom, back of the house': ['p. ej. baño del pasillo de arriba, parte de atrás de la casa', 'مثال: حمّام الممر في الطابق العلوي، خلف المنزل', '例如：楼上走廊卫生间、房子后面', '例：2階廊下のトイレ、家の裏側', 'vd. phòng tắm hành lang trên lầu, phía sau nhà', '예: 2층 복도 욕실, 집 뒤편'],
'New work at one of your properties. Someone from our team will be with you shortly.': ['Trabajo nuevo en una de sus propiedades. Alguien de nuestro equipo se comunicará con usted pronto.', 'عمل جديد في أحد عقاراتك. سيتواصل معك أحد أفراد فريقنا قريبًا.', '在您的某处房产开展新工程。我们的团队会尽快与您联系。', 'お持ちの物件での新しい工事。担当者がすぐにご連絡します。', 'Công việc mới tại một bất động sản của bạn. Đội ngũ chúng tôi sẽ liên hệ sớm.', '보유하신 부동산의 새 공사입니다. 곧 담당자가 연락드립니다.'],
'Property / address': ['Propiedad / dirección', 'العقار / العنوان', '房产 / 地址', '物件 / 住所', 'Bất động sản / địa chỉ', '부동산 / 주소'],
'Not listed? Pick "A different address" and type it.': ['¿No aparece? Escoja "Otra dirección" y escríbala.', 'غير موجود؟ اختر «عنوان آخر» واكتبه.', '没有列出？选择“其他地址”并输入。', '一覧にない場合は「別の住所」を選んで入力してください。', 'Không có trong danh sách? Chọn "Địa chỉ khác" rồi nhập.', '목록에 없나요? "다른 주소"를 선택하고 입력하세요.'],
'A different address': ['Otra dirección', 'عنوان آخر', '其他地址', '別の住所', 'Địa chỉ khác', '다른 주소'],
'Type of work': ['Tipo de trabajo', 'نوع العمل', '工程类型', '工事の種類', 'Loại công việc', '공사 종류'],
'Describe the project': ['Describa el proyecto', 'صِف المشروع', '描述项目', '工事の内容', 'Mô tả dự án', '공사 내용 설명'],
'What do you need? (a few sentences is fine)': ['¿Qué necesita? (unas frases bastan)', 'ماذا تحتاج؟ (بضع جمل تكفي)', '您需要什么？（几句话即可）', 'ご希望の内容は？（数行で大丈夫です）', 'Bạn cần gì? (vài câu là được)', '무엇이 필요하신가요? (몇 문장이면 충분합니다)'],
'e.g. {name}': ['p. ej. {name}', 'مثال: {name}', '例如：{name}', '例：{name}', 'vd. {name}', '예: {name}'],
/* ── report an issue ── */
'Add photos ({n}/{n2})': ['Agregar fotos ({n}/{n2})', 'أضف صورًا ({n}/{n2})', '添加照片（{n}/{n2}）', '写真を追加（{n}/{n2}）', 'Thêm hình ({n}/{n2})', '사진 추가 ({n}/{n2})'],
'Water coming in right now or anything unsafe? Call our 24/7 emergency line {name}.': ['¿Está entrando agua ahora o hay algo peligroso? Llame a nuestra línea de emergencia 24/7 {name}.', 'هل تتسرب المياه الآن أو هناك خطر؟ اتصل بخط الطوارئ على مدار الساعة {name}.', '正在漏水或有安全隐患？请拨打我们的 24 小时紧急电话 {name}。', '今まさに水が入ってくる、または危険がある場合は、24時間緊急ダイヤル {name} へ。', 'Nước đang tràn vào hoặc có gì nguy hiểm? Gọi đường dây khẩn cấp 24/7 {name}.', '지금 물이 새거나 위험한 상황인가요? 24시간 긴급 전화 {name}로 연락하세요.'],
'What is wrong, and where? (for example: a leak at the back bedroom ceiling)': ['¿Qué pasa y dónde? (por ejemplo: una gotera en el techo del cuarto de atrás)', 'ما المشكلة وأين؟ (مثال: تسرّب في سقف غرفة النوم الخلفية)', '出了什么问题，在哪里？（例如：后卧室天花板漏水）', 'どこで何が起きていますか？（例：奥の寝室の天井から雨漏り）', 'Có vấn đề gì, ở đâu? (ví dụ: dột ở trần phòng ngủ sau)', '어디에 어떤 문제가 있나요? (예: 뒤쪽 침실 천장 누수)'],
'What is wrong': ['Qué pasa', 'ما المشكلة', '出了什么问题', '不具合の内容', 'Có vấn đề gì', '문제 내용'],
'Send report': ['Enviar reporte', 'أرسل البلاغ', '提交报告', '報告を送る', 'Gửi báo cáo', '신고 보내기'],
/* ── household add ── */
'Mobile (if no e-mail)': ['Celular (si no tiene correo)', 'الجوال (إن لم يوجد بريد)', '手机（如无邮箱）', '携帯（メールがない場合）', 'Di động (nếu không có email)', '휴대폰(이메일이 없으면)'],
'Their name': ['Su nombre', 'اسمه', '对方姓名', 'お名前', 'Tên của họ', '이름'],
'E-mail (best)': ['Correo (mejor)', 'البريد الإلكتروني (الأفضل)', '邮箱（推荐）', 'メール（おすすめ）', 'Email (tốt nhất)', '이메일(권장)'],
'Send invite': ['Enviar invitación', 'أرسل الدعوة', '发送邀请', '招待を送る', 'Gửi lời mời', '초대 보내기'],
/* ── home record entry ── */
'What is it?': ['¿Qué es?', 'ما هو؟', '是什么？', '何ですか？', 'Đây là gì?', '무엇인가요?'],
'This is': ['Esto es', 'هذا', '这是', 'これは', 'Đây là', '이것은'],
'Room or area': ['Cuarto o área', 'الغرفة أو المنطقة', '房间或区域', '部屋・場所', 'Phòng hoặc khu vực', '방 또는 구역'],
'Product': ['Producto', 'المنتج', '产品', '製品', 'Sản phẩm', '제품'],
'Brand': ['Marca', 'العلامة التجارية', '品牌', 'メーカー', 'Thương hiệu', '브랜드'],
'Color name': ['Nombre del color', 'اسم اللون', '颜色名称', '色の名前', 'Tên màu', '색상 이름'],
'Color code': ['Código del color', 'رمز اللون', '颜色代码', '色番号', 'Mã màu', '색상 코드'],
'Finish': ['Acabado', 'التشطيب', '表面处理', '仕上げ', 'Hoàn thiện bề mặt', '마감'],
'Notes': ['Notas', 'ملاحظات', '备注', 'メモ', 'Ghi chú', '메모'],
'Add a photo': ['Agregar una foto', 'أضف صورة', '添加照片', '写真を追加', 'Thêm hình', '사진 추가'],
'Up to 6 photos': ['Hasta 6 fotos', 'حتى 6 صور', '最多 6 张照片', '写真は6枚まで', 'Tối đa 6 hình', '사진 최대 6장'],
'e.g. Kitchen, Living room, Front of house': ['p. ej. Cocina, Sala, Frente de la casa', 'مثال: المطبخ، غرفة المعيشة، واجهة المنزل', '例如：厨房、客厅、房屋正面', '例：キッチン、リビング、家の正面', 'vd. Bếp, Phòng khách, Mặt tiền', '예: 주방, 거실, 집 앞면'],
'e.g. Duration shingles, LVP': ['p. ej. tejas Duration, piso LVP', 'مثال: ألواح Duration، أرضيات LVP', '例如：Duration 瓦片、LVP 地板', '例：Duration 屋根材、LVP 床材', 'vd. ngói Duration, sàn LVP', '예: Duration 슁글, LVP 바닥재'],
'What we have now': ['Lo que tenemos ahora', 'الموجود حاليًا', '现有的', '今あるもの', 'Đang có', '현재 있는 것'],
'What we may want': ['Lo que quizá queramos', 'ما قد نرغب فيه', '想要的', '検討中のもの', 'Có thể muốn', '원하는 것'],
'What we used': ['Lo que usamos', 'ما استخدمناه', '我们使用的', '使用したもの', 'Những gì đã dùng', '사용한 것'],
'Your Project Manager fills this in as the job goes — the materials and colors used on your home.': ['Su gerente de proyecto lo llena a medida que avanza el trabajo — los materiales y colores usados en su casa.', 'يملؤه مدير مشروعك مع تقدّم العمل — المواد والألوان المستخدمة في منزلك.', '项目经理会随工程进展填写——您家使用的材料和颜色。', '工事の進行に合わせて担当者が記入します — お住まいに使った素材と色です。', 'Quản lý dự án điền theo tiến độ — vật liệu và màu sắc đã dùng cho nhà bạn.', '공사가 진행되면서 프로젝트 매니저가 채웁니다 — 집에 사용한 자재와 색상입니다.'],
'Warranties': ['Garantías', 'الضمانات', '保修', '保証', 'Bảo hành', '보증'],
'Roof warranty — {n} years — starts when the job is complete': ['Garantía del techo — {n} años — empieza cuando se termina el trabajo', 'ضمان السقف — {n} سنوات — يبدأ عند اكتمال العمل', '屋顶保修——{n} 年——完工时开始', '屋根の保証 — {n} 年 — 工事完了時から', 'Bảo hành mái — {n} năm — bắt đầu khi hoàn thành', '지붕 보증 — {n}년 — 공사 완료 시 시작'],
'Something missing or wrong? Tell your Project Manager or call GrayCo at {name}. This record stays here for as long as you own your home.': ['¿Falta algo o está mal? Dígaselo a su gerente de proyecto o llame a GrayCo al {name}. Este registro queda aquí mientras sea dueño de su casa.', 'هل هناك نقص أو خطأ؟ أخبر مدير مشروعك أو اتصل بـ GrayCo على {name}. يبقى هذا السجل هنا طوال ملكيتك للمنزل.', '有遗漏或错误？请告诉项目经理或致电 GrayCo {name}。只要您拥有这套房子，这份档案就会一直保留。', '抜けや間違いがあれば担当者に伝えるか、GrayCo（{name}）へお電話ください。この記録はお住まいである限りここに残ります。', 'Thiếu hoặc sai? Báo quản lý dự án hoặc gọi GrayCo {name}. Hồ sơ này lưu ở đây suốt thời gian bạn sở hữu nhà.', '빠졌거나 틀린 것이 있나요? 프로젝트 매니저에게 알리시거나 GrayCo {name}로 전화하세요. 이 기록은 집을 소유하시는 동안 여기에 남습니다.'],
/* ── signing / crew results ── */
'Send — I will not sign this': ['Enviar — No voy a firmar esto', 'إرسال — لن أوقّع هذا', '发送——我不签署', '送信 — 署名しません', 'Gửi — Tôi sẽ không ký', '보내기 — 서명하지 않겠습니다'],
"You asked on {d} — your Project Manager will add your crew's contacts here.": ['Lo pidió el {d} — su gerente de proyecto agregará aquí los contactos de su equipo.', 'طلبت ذلك في {d} — سيضيف مدير مشروعك أرقام فريق العمل هنا.', '您已于 {d} 申请——项目经理会在这里添加施工人员的联系方式。', '{d} にお申し込み済み — 担当者がここに職人さんの連絡先を追加します。', 'Bạn đã yêu cầu ngày {d} — quản lý dự án sẽ thêm liên hệ của đội thợ ở đây.', '{d}에 요청하셨습니다 — 프로젝트 매니저가 여기에 작업팀 연락처를 추가합니다.'],
"Sent — your Project Manager will add your crew's contacts here once approved.": ['Enviado — su gerente de proyecto agregará aquí los contactos de su equipo cuando lo apruebe.', 'تم الإرسال — سيضيف مدير مشروعك أرقام فريق العمل هنا بعد الموافقة.', '已发送——批准后项目经理会在这里添加施工人员的联系方式。', '送信しました — 承認後、担当者がここに職人さんの連絡先を追加します。', 'Đã gửi — quản lý dự án sẽ thêm liên hệ của đội thợ ở đây sau khi duyệt.', '보냈습니다 — 승인되면 프로젝트 매니저가 여기에 작업팀 연락처를 추가합니다.'],
'Hide': ['Ocultar', 'إخفاء', '隐藏', '隠す', 'Ẩn', '숨기기'],
'Thank you — you told us you paid {amt} by {x} on {name}. The office is confirming it; the invoice shows paid once it is confirmed.': ['Gracias — nos dijo que pagó {amt} con {x} el {name}. La oficina lo está confirmando; la factura aparece pagada cuando se confirme.', 'شكرًا — أخبرتنا أنك دفعت {amt} عن طريق {x} في {name}. يتحقق المكتب من ذلك؛ وستظهر الفاتورة مدفوعة بعد التأكيد.', '谢谢——您告诉我们已于 {name} 以{x}支付 {amt}。办公室正在确认；确认后发票会显示已付。', 'ありがとうございます — {name} に{x}で {amt} お支払いいただいたと承りました。事務所で確認中です。確認後、請求書が支払済みになります。', 'Cảm ơn — bạn cho biết đã trả {amt} bằng {x} ngày {name}. Văn phòng đang xác nhận; hóa đơn sẽ hiện đã trả sau khi xác nhận.', '감사합니다 — {name}에 {x}(으)로 {amt}을 결제하셨다고 알려 주셨습니다. 사무실에서 확인 중이며, 확인되면 청구서가 결제 완료로 표시됩니다.'],
/* ── errors, checks and toasts ── */
'No connection — check your signal and try again.': ['Sin conexión — revise su señal e intente otra vez.', 'لا يوجد اتصال — تحقّق من الإشارة وحاول مجددًا.', '没有网络——请检查信号后重试。', '接続できません — 電波を確認してもう一度お試しください。', 'Không có kết nối — kiểm tra sóng rồi thử lại.', '연결되지 않았습니다 — 신호를 확인하고 다시 시도하세요.'],
'No connection — check your signal and try again, or call us at {name}.': ['Sin conexión — revise su señal e intente otra vez, o llámenos al {name}.', 'لا يوجد اتصال — تحقّق من الإشارة وحاول مجددًا، أو اتصل بنا على {name}.', '没有网络——请检查信号后重试，或致电 {name}。', '接続できません — 電波を確認して再度お試しいただくか、{name} へお電話ください。', 'Không có kết nối — kiểm tra sóng rồi thử lại, hoặc gọi {name}.', '연결되지 않았습니다 — 신호를 확인하고 다시 시도하시거나 {name}로 전화하세요.'],
'No connection — try again, or call {name}.': ['Sin conexión — intente otra vez, o llame al {name}.', 'لا يوجد اتصال — حاول مجددًا، أو اتصل على {name}.', '没有网络——请重试，或致电 {name}。', '接続できません — もう一度お試しいただくか、{name} へお電話ください。', 'Không có kết nối — thử lại, hoặc gọi {name}.', '연결되지 않았습니다 — 다시 시도하시거나 {name}로 전화하세요.'],
'That did not go through — please try again.': ['No se pudo enviar — intente otra vez.', 'لم تتم العملية — حاول مرة أخرى.', '没有成功——请重试。', 'うまく送れませんでした — もう一度お試しください。', 'Chưa gửi được — hãy thử lại.', '처리되지 않았습니다 — 다시 시도해 주세요.'],
'That did not go through. Try again.': ['No se pudo enviar. Intente otra vez.', 'لم تتم العملية. حاول مرة أخرى.', '没有成功，请重试。', 'うまく送れませんでした。もう一度お試しください。', 'Chưa gửi được. Hãy thử lại.', '처리되지 않았습니다. 다시 시도하세요.'],
'That did not go through — try again, or call {name}.': ['No se pudo enviar — intente otra vez, o llame al {name}.', 'لم تتم العملية — حاول مجددًا، أو اتصل على {name}.', '没有成功——请重试，或致电 {name}。', 'うまく送れませんでした — もう一度お試しいただくか、{name} へお電話ください。', 'Chưa gửi được — thử lại, hoặc gọi {name}.', '처리되지 않았습니다 — 다시 시도하시거나 {name}로 전화하세요.'],
'Could not open it.': ['No se pudo abrir.', 'تعذّر فتحه.', '无法打开。', '開けませんでした。', 'Không mở được.', '열 수 없습니다.'],
'Could not open it — call GrayCo {name}.': ['No se pudo abrir — llame a GrayCo {name}.', 'تعذّر فتحه — اتصل بـ GrayCo على {name}.', '无法打开——请致电 GrayCo {name}。', '開けませんでした — GrayCo（{name}）へお電話ください。', 'Không mở được — gọi GrayCo {name}.', '열 수 없습니다 — GrayCo {name}로 전화하세요.'],
'Could not read that file.': ['No se pudo leer ese archivo.', 'تعذّرت قراءة هذا الملف.', '无法读取该文件。', 'そのファイルを読み込めませんでした。', 'Không đọc được tệp đó.', '파일을 읽을 수 없습니다.'],
'Could not read that photo.': ['No se pudo leer esa foto.', 'تعذّرت قراءة هذه الصورة.', '无法读取该照片。', 'その写真を読み込めませんでした。', 'Không đọc được hình đó.', '사진을 읽을 수 없습니다.'],
'Please wait a minute, then try again.': ['Espere un minuto y vuelva a intentarlo.', 'انتظر دقيقة ثم حاول مجددًا.', '请稍等一分钟再试。', '1分ほど待ってからもう一度お試しください。', 'Vui lòng đợi một phút rồi thử lại.', '1분 후에 다시 시도해 주세요.'],
'Please type your full name.': ['Escriba su nombre completo.', 'يرجى كتابة اسمك الكامل.', '请输入您的全名。', 'フルネームを入力してください。', 'Vui lòng nhập họ và tên.', '성명을 입력해 주세요.'],
'Please type your full name (letters only) to sign.': ['Escriba su nombre completo (solo letras) para firmar.', 'يرجى كتابة اسمك الكامل (أحرف فقط) للتوقيع.', '请输入全名（仅限字母）以签署。', '署名するにはフルネーム（文字のみ）を入力してください。', 'Vui lòng nhập họ và tên (chỉ chữ cái) để ký.', '서명하려면 성명(문자만)을 입력해 주세요.'],
'Please tick the box to accept.': ['Marque la casilla para aceptar.', 'يرجى تحديد المربع للقبول.', '请勾选方框以接受。', '承諾するにはチェックを入れてください。', 'Vui lòng đánh dấu ô để chấp nhận.', '수락하려면 확인란을 선택해 주세요.'],
'Please tick the box to agree.': ['Marque la casilla para aceptar.', 'يرجى تحديد المربع للموافقة.', '请勾选方框以同意。', '同意するにはチェックを入れてください。', 'Vui lòng đánh dấu ô để đồng ý.', '동의하려면 확인란을 선택해 주세요.'],
'Please tick the box to approve.': ['Marque la casilla para aprobar.', 'يرجى تحديد المربع للاعتماد.', '请勾选方框以批准。', '承認するにはチェックを入れてください。', 'Vui lòng đánh dấu ô để duyệt.', '승인하려면 확인란을 선택해 주세요.'],
'Please tick the box to confirm.': ['Marque la casilla para confirmar.', 'يرجى تحديد المربع للتأكيد.', '请勾选方框以确认。', '確認のためチェックを入れてください。', 'Vui lòng đánh dấu ô để xác nhận.', '확인란을 선택해 주세요.'],
'Please tick the box to agree to do business electronically.': ['Marque la casilla para aceptar hacer trámites electrónicamente.', 'يرجى تحديد المربع للموافقة على التعامل إلكترونيًا.', '请勾选方框，同意以电子方式办理。', '電子的な手続きに同意するにはチェックを入れてください。', 'Vui lòng đánh dấu ô để đồng ý giao dịch điện tử.', '전자 방식 거래에 동의하려면 확인란을 선택해 주세요.'],
'Please tick the box to agree to do business electronically, then sign.': ['Marque la casilla para aceptar hacer trámites electrónicamente y luego firme.', 'يرجى تحديد المربع للموافقة على التعامل إلكترونيًا ثم التوقيع.', '请勾选方框同意以电子方式办理，然后签署。', '電子的な手続きに同意するチェックを入れてから署名してください。', 'Vui lòng đánh dấu ô đồng ý giao dịch điện tử, rồi ký.', '전자 방식 거래 동의란을 선택한 후 서명해 주세요.'],
'Please tick the box to confirm you received the Notice of Cancellation.': ['Marque la casilla para confirmar que recibió el Aviso de Cancelación.', 'يرجى تحديد المربع لتأكيد استلامك إشعار الإلغاء.', '请勾选方框，确认您已收到取消通知。', '解約通知を受け取ったことを確認するチェックを入れてください。', 'Vui lòng đánh dấu ô xác nhận đã nhận Thông báo hủy.', '해약 통지서를 받았음을 확인하는 확인란을 선택해 주세요.'],
'Please tell your Project Manager why in a few words, then send.': ['Dígale a su gerente de proyecto por qué en pocas palabras y envíelo.', 'يرجى إخبار مدير مشروعك بالسبب بكلمات قليلة ثم الإرسال.', '请用几句话告诉项目经理原因，然后发送。', '理由をひとこと担当者に書いてから送信してください。', 'Vui lòng cho quản lý dự án biết lý do vài chữ, rồi gửi.', '프로젝트 매니저에게 이유를 짧게 적은 후 보내 주세요.'],
'Please tell your Project Manager why in a few words, then tap Send.': ['Dígale a su gerente de proyecto por qué en pocas palabras y toque Enviar.', 'يرجى إخبار مدير مشروعك بالسبب بكلمات قليلة ثم الضغط على «إرسال».', '请用几句话告诉项目经理原因，然后点“发送”。', '理由をひとこと担当者に書いてから「送信」を押してください。', 'Vui lòng cho quản lý dự án biết lý do vài chữ, rồi chạm Gửi.', '프로젝트 매니저에게 이유를 짧게 적은 후 보내기를 눌러 주세요.'],
'Please enter the 10-digit mobile number for texts, or leave the text-message box unticked.': ['Escriba el número de celular de 10 dígitos para mensajes de texto, o deje sin marcar la casilla de mensajes.', 'يرجى إدخال رقم الجوال المكوّن من 10 أرقام للرسائل النصية، أو اترك مربع الرسائل دون تحديد.', '请输入用于短信的 10 位手机号，或不要勾选短信方框。', 'ショートメール用の10桁の携帯番号を入力するか、チェックを外してください。', 'Vui lòng nhập số di động 10 số để nhận tin nhắn, hoặc bỏ chọn ô tin nhắn.', '문자 받을 10자리 휴대폰 번호를 입력하거나 문자 확인란을 비워 두세요.'],
'Please enter the 10-digit mobile number for texts, or leave the offers box unticked.': ['Escriba el número de celular de 10 dígitos para mensajes de texto, o deje sin marcar la casilla de ofertas.', 'يرجى إدخال رقم الجوال المكوّن من 10 أرقام للرسائل النصية، أو اترك مربع العروض دون تحديد.', '请输入用于短信的 10 位手机号，或不要勾选优惠方框。', 'ショートメール用の10桁の携帯番号を入力するか、お得情報のチェックを外してください。', 'Vui lòng nhập số di động 10 số để nhận tin nhắn, hoặc bỏ chọn ô ưu đãi.', '문자 받을 10자리 휴대폰 번호를 입력하거나 혜택 확인란을 비워 두세요.'],
'Please add their phone or e-mail.': ['Agregue su teléfono o correo.', 'يرجى إضافة هاتفه أو بريده.', '请添加对方的电话或邮箱。', '電話番号かメールを入力してください。', 'Vui lòng thêm số điện thoại hoặc email của họ.', '전화번호나 이메일을 추가해 주세요.'],
"Please add your friend's name.": ['Agregue el nombre de su amigo.', 'يرجى إضافة اسم صديقك.', '请添加朋友的姓名。', 'お友だちのお名前を入力してください。', 'Vui lòng thêm tên người bạn.', '친구 이름을 추가해 주세요.'],
'Please add a phone number or an e-mail so your Project Manager can reach them.': ['Agregue un teléfono o un correo para que su gerente de proyecto pueda contactarlos.', 'يرجى إضافة رقم هاتف أو بريد ليتمكن مدير مشروعك من التواصل معه.', '请添加电话或邮箱，方便项目经理联系对方。', '担当者が連絡できるよう、電話番号かメールを入力してください。', 'Vui lòng thêm số điện thoại hoặc email để quản lý dự án liên lạc.', '프로젝트 매니저가 연락할 수 있도록 전화번호나 이메일을 추가해 주세요.'],
'Your sign-in has expired. Sign in again.': ['Su sesión venció. Entre otra vez.', 'انتهت صلاحية تسجيل دخولك. سجّل الدخول مرة أخرى.', '登录已过期，请重新登录。', 'ログインの有効期限が切れました。もう一度ログインしてください。', 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.', '로그인이 만료되었습니다. 다시 로그인하세요.'],
'This was already done — reload the page.': ['Esto ya se hizo — vuelva a cargar la página.', 'تم هذا بالفعل — أعد تحميل الصفحة.', '这已经完成了——请刷新页面。', 'すでに完了しています — ページを再読み込みしてください。', 'Việc này đã xong — hãy tải lại trang.', '이미 처리되었습니다 — 페이지를 새로 고치세요.'],
'That invoice is not in your portal.': ['Esa factura no está en su portal.', 'هذه الفاتورة ليست في بوابتك.', '该发票不在您的门户中。', 'その請求書はポータルにありません。', 'Hóa đơn đó không có trong cổng của bạn.', '그 청구서는 포털에 없습니다.'],
'That paper is not on your job.': ['Ese documento no es de su trabajo.', 'هذا المستند ليس ضمن مشروعك.', '该文件不属于您的工程。', 'その書類はこの工事のものではありません。', 'Giấy tờ đó không thuộc công trình của bạn.', '그 서류는 이 공사의 것이 아닙니다.'],
'We could not save it just now. Please try again in a minute.': ['No pudimos guardarlo ahora. Intente otra vez en un minuto.', 'تعذّر الحفظ الآن. حاول مجددًا بعد دقيقة.', '暂时无法保存，请一分钟后重试。', '今は保存できませんでした。1分後にもう一度お試しください。', 'Chưa lưu được. Vui lòng thử lại sau một phút.', '지금은 저장할 수 없습니다. 1분 후 다시 시도해 주세요.'],
'This is a preview — only the customer can do this from their own portal.': ['Esto es una vista previa — solo el cliente puede hacerlo desde su propio portal.', 'هذه معاينة — لا يمكن ذلك إلا للعميل من بوابته.', '这是预览——只有客户本人能在自己的门户中操作。', 'これはプレビューです — お客様ご本人のポータルからのみ操作できます。', 'Đây là bản xem trước — chỉ khách hàng mới làm được từ cổng của mình.', '미리보기입니다 — 고객 본인의 포털에서만 할 수 있습니다.'],
'Saved': ['Guardado', 'تم الحفظ', '已保存', '保存しました', 'Đã lưu', '저장됨'],
'Sent to GrayCo': ['Enviado a GrayCo', 'أُرسل إلى GrayCo', '已发送给 GrayCo', 'GrayCo に送信しました', 'Đã gửi cho GrayCo', 'GrayCo에 보냈습니다'],
'Sent — thank you!': ['Enviado — ¡gracias!', 'تم الإرسال — شكرًا لك!', '已发送——谢谢！', '送信しました — ありがとうございます！', 'Đã gửi — cảm ơn bạn!', '보냈습니다 — 감사합니다!'],
'Thank you — your Project Manager has it.': ['Gracias — ya lo tiene su gerente de proyecto.', 'شكرًا — وصل إلى مدير مشروعك.', '谢谢——项目经理已收到。', 'ありがとうございます — 担当者に届きました。', 'Cảm ơn — quản lý dự án đã nhận được.', '감사합니다 — 프로젝트 매니저에게 전달되었습니다.'],
'Your request was sent.': ['Su solicitud fue enviada.', 'تم إرسال طلبك.', '您的申请已提交。', '依頼を送信しました。', 'Đã gửi yêu cầu của bạn.', '요청을 보냈습니다.'],
'Request sent': ['Solicitud enviada', 'تم إرسال الطلب', '申请已提交', '依頼を送信しました', 'Đã gửi yêu cầu', '요청을 보냈습니다'],
'Uploading…': ['Subiendo…', 'جارٍ الرفع…', '正在上传…', 'アップロード中…', 'Đang tải lên…', '업로드 중…'],
'Photo added': ['Foto agregada', 'أُضيفت الصورة', '照片已添加', '写真を追加しました', 'Đã thêm hình', '사진을 추가했습니다'],
'That file is too big (4 MB at most).': ['Ese archivo es demasiado grande (4 MB como máximo).', 'هذا الملف كبير جدًا (4 ميغابايت كحد أقصى).', '文件太大（最多 4 MB）。', 'ファイルが大きすぎます（最大 4 MB）。', 'Tệp quá lớn (tối đa 4 MB).', '파일이 너무 큽니다(최대 4MB).'],
/* ── status words the server sends ── */
'Pending': ['Pendiente', 'قيد الانتظار', '待处理', '保留中', 'Đang chờ', '대기 중'],
'Approved': ['Aprobado', 'معتمد', '已批准', '承認済み', 'Đã duyệt', '승인됨'],
'Waiting': ['En espera', 'في الانتظار', '等待中', '待機中', 'Đang chờ', '대기 중'],
'New': ['Nuevo', 'جديد', '新', '新規', 'Mới', '신규'],
'Open now': ['Abrir ahora', 'افتح الآن', '立即打开', '今すぐ開く', 'Mở ngay', '지금 열기'],
'Turn on notifications': ['Activar notificaciones', 'تفعيل الإشعارات', '开启通知', '通知をオンにする', 'Bật thông báo', '알림 켜기'],
'Notifications are on': ['Las notificaciones están activadas', 'الإشعارات مفعّلة', '通知已开启', '通知はオンです', 'Đã bật thông báo', '알림이 켜져 있습니다'],
'Make GrayCo Portal an app?': ['¿Convertir el Portal GrayCo en una app?', 'هل تريد جعل بوابة GrayCo تطبيقًا؟', '把 GrayCo 门户变成应用？', 'GrayCo ポータルをアプリにしますか？', 'Biến Cổng GrayCo thành ứng dụng?', 'GrayCo 포털을 앱으로 만들까요?'],
'Your schedule — next 2 weeks': ['Su calendario — próximas 2 semanas', 'جدولك — الأسبوعان القادمان', '您的日程——未来两周', 'スケジュール — 今後2週間', 'Lịch của bạn — 2 tuần tới', '일정 — 앞으로 2주'],
'Estimated completion': ['Terminación estimada', 'الإنجاز المتوقع', '预计完工', '完了予定', 'Dự kiến hoàn thành', '완료 예정'],
'Estimated completion: {d}': ['Terminación estimada: {d}', 'الإنجاز المتوقع: {d}', '预计完工：{d}', '完了予定：{d}', 'Dự kiến hoàn thành: {d}', '완료 예정: {d}'],
'Next step': ['Siguiente paso', 'الخطوة التالية', '下一步', '次のステップ', 'Bước tiếp theo', '다음 단계'],
'Next step: {x}': ['Siguiente paso: {x}', 'الخطوة التالية: {x}', '下一步：{x}', '次のステップ：{x}', 'Bước tiếp theo: {x}', '다음 단계: {x}'],
'Tentative': ['Tentativo', 'مبدئي', '暂定', '仮', 'Dự kiến', '잠정'],
'Ask for a different day': ['Pedir otro día', 'اطلب يومًا آخر', '申请改期', '別の日を希望', 'Xin đổi ngày khác', '다른 날 요청'],
'Your Superintendent': ['Su supervisor de obra', 'مشرف الموقع', '您的现场主管', '現場監督', 'Giám sát công trình', '현장 감독'],
'Work phone': ['Teléfono del trabajo', 'هاتف العمل', '工作电话', '仕事用電話', 'Điện thoại công việc', '업무 전화'],
'Work e-mail': ['Correo del trabajo', 'بريد العمل', '工作邮箱', '仕事用メール', 'Email công việc', '업무 이메일'],
'One moment…': ['Un momento…', 'لحظة من فضلك…', '请稍候…', '少々お待ちください…', 'Chờ một chút…', '잠시만요…'],
'balance {amt}': ['saldo {amt}', 'الرصيد {amt}', '余额 {amt}', '残高 {amt}', 'số dư {amt}', '잔액 {amt}'],
/* ── home record & selections (homesel-portal.js) ── */
'{n} waiting for your OK': ['{n} esperando su aprobación', '{n} بانتظار موافقتك', '{n} 项等您确认', '{n} 件があなたの OK 待ち', '{n} mục chờ bạn đồng ý', '{n}건 확인 대기'],
'Please choose / please OK': ['Por favor elija / apruebe', 'يرجى الاختيار / الموافقة', '请选择 / 请确认', '選んでください / OK をお願いします', 'Vui lòng chọn / đồng ý', '선택 / 확인해 주세요'],
'OK this one': ['Apruebo este', 'أوافق على هذا', '就选这个', 'これで OK', 'Đồng ý cái này', '이것으로 확인'],
'Question': ['Pregunta', 'سؤال', '提问', '質問', 'Câu hỏi', '질문'],
'Ask your project team about these choices': ['Pregunte a su equipo sobre estas opciones', 'اسأل فريق مشروعك عن هذه الخيارات', '就这些选项询问您的项目团队', 'この選択肢についてチームに質問する', 'Hỏi đội dự án về các lựa chọn này', '이 선택지에 대해 프로젝트 팀에 질문하기'],
'You chose this': ['Usted eligió este', 'اخترت هذا', '您选了这个', 'これを選びました', 'Bạn đã chọn cái này', '이것을 선택하셨습니다'],
'Thank you — your choice is recorded.': ['Gracias — su elección quedó registrada.', 'شكرًا — تم تسجيل اختيارك.', '谢谢——您的选择已记录。', 'ありがとうございます — 選択を記録しました。', 'Cảm ơn — lựa chọn của bạn đã được ghi lại.', '감사합니다 — 선택이 기록되었습니다.'],
'Sent — your project team will answer here.': ['Enviado — su equipo le responderá aquí.', 'تم الإرسال — سيجيبك فريق مشروعك هنا.', '已发送——项目团队会在这里回复。', '送信しました — チームがここで回答します。', 'Đã gửi — đội dự án sẽ trả lời tại đây.', '보냈습니다 — 프로젝트 팀이 여기서 답변합니다.'],
'Your name': ['Su nombre', 'اسمك', '您的姓名', 'お名前', 'Tên của bạn', '이름'],
'Saved.': ['Guardado.', 'تم الحفظ.', '已保存。', '保存しました。', 'Đã lưu.', '저장되었습니다.'],
'No connection — please try again.': ['Sin conexión — intente de nuevo.', 'لا يوجد اتصال — حاول مرة أخرى.', '没有网络——请重试。', '接続できません — もう一度お試しください。', 'Không có kết nối — hãy thử lại.', '연결되지 않았습니다 — 다시 시도해 주세요.'],
'All': ['Todo', 'الكل', '全部', 'すべて', 'Tất cả', '전체'],
'Added by you': ['Agregado por usted', 'أضفته أنت', '您添加的', 'あなたが追加', 'Bạn đã thêm', '내가 추가함'],
'Approved by {name}': ['Aprobado por {name}', 'اعتمده {name}', '由 {name} 确认', '{name} が承認', '{name} đã duyệt', '{name} 승인'],
'Please choose by {d}': ['Por favor elija antes del {d}', 'يرجى الاختيار قبل {d}', '请在 {d} 前选择', '{d} までにお選びください', 'Vui lòng chọn trước {d}', '{d}까지 선택해 주세요'],
'Price': ['Precio', 'السعر', '价格', '価格', 'Giá', '가격'],
'Removed from your list.': ['Quitado de su lista.', 'أُزيل من قائمتك.', '已从您的列表中移除。', 'リストから削除しました。', 'Đã gỡ khỏi danh sách.', '목록에서 삭제했습니다.'],
'Remove from my list': ['Quitar de mi lista', 'إزالة من قائمتي', '从我的列表中移除', 'リストから削除', 'Gỡ khỏi danh sách', '내 목록에서 삭제'],
'View photo': ['Ver foto', 'عرض الصورة', '查看照片', '写真を見る', 'Xem hình', '사진 보기'],
'Edit': ['Editar', 'تعديل', '编辑', '編集', 'Sửa', '수정'],
'See the product': ['Ver el producto', 'عرض المنتج', '查看产品', '製品を見る', 'Xem sản phẩm', '제품 보기'],
'We may want': ['Quizá queramos', 'قد نرغب فيه', '可能想要', '検討中', 'Có thể muốn', '원할 수도 있음'],
'Selected for a job': ['Elegido para un trabajo', 'مختار لمشروع', '已选用于工程', '工事用に選択済み', 'Đã chọn cho công trình', '공사용으로 선택됨'],
'Selected for {name}': ['Elegido para {name}', 'مختار لـ {name}', '已选用于 {name}', '{name} 用に選択済み', 'Đã chọn cho {name}', '{name}용으로 선택됨'],
'Floors': ['Pisos', 'الأرضيات', '地板', '床', 'Sàn', '바닥'],
'Paint / walls': ['Pintura / paredes', 'الدهان / الجدران', '油漆 / 墙面', '塗装 / 壁', 'Sơn / tường', '도장 / 벽'],
'Trim': ['Molduras', 'الحواف', '装饰线条', '見切り・巾木', 'Nẹp viền', '몰딩'],
'Ceilings': ['Techos interiores', 'الأسقف الداخلية', '天花板', '天井', 'Trần nhà', '천장'],
'Siding': ['Revestimiento', 'الكسوة الخارجية', '外墙板', '外壁材', 'Ốp tường ngoài', '외벽 사이딩'],
'Backsplash / tile': ['Salpicadero / azulejo', 'بلاط الجدار / البلاط', '防溅墙 / 瓷砖', 'キッチンパネル / タイル', 'Ốp bếp / gạch', '백스플래시 / 타일'],
'Plumbing fixtures': ['Accesorios de plomería', 'تجهيزات السباكة', '卫浴洁具', '水まわり設備', 'Thiết bị vệ sinh', '배관 설비'],
'Lighting': ['Iluminación', 'الإضاءة', '照明', '照明', 'Chiếu sáng', '조명'],
'Hardware': ['Herrajes', 'المقابض والإكسسوارات', '五金件', '金物', 'Phụ kiện kim khí', '철물'],
'Appliances': ['Electrodomésticos', 'الأجهزة المنزلية', '家电', '家電', 'Thiết bị gia dụng', '가전제품'],
'Windows / doors': ['Ventanas / puertas', 'النوافذ / الأبواب', '门窗', '窓 / ドア', 'Cửa sổ / cửa ra vào', '창문 / 문'],
/* ── selections / choices / needs / claim cards (shared words) ── */
'Your selections': ['Sus selecciones', 'اختياراتك', '您的选材', '仕様の選択', 'Lựa chọn của bạn', '선택 사항'],
'Choices for your project': ['Opciones para su proyecto', 'خيارات مشروعك', '项目选项', 'プロジェクトの選択肢', 'Lựa chọn cho dự án', '프로젝트 선택 사항'],
'Needs you': ['Lo necesitamos', 'بانتظارك', '需要您处理', 'ご対応ください', 'Cần bạn', '확인 필요'],
'Your insurance claim': ['Su reclamo de seguro', 'مطالبة التأمين الخاصة بك', '您的保险理赔', '保険請求', 'Yêu cầu bảo hiểm của bạn', '보험 청구'],
'Leave a review': ['Deje una reseña', 'اترك تقييمًا', '写评价', 'レビューを書く', 'Để lại đánh giá', '리뷰 남기기'],
'Maintenance plans': ['Planes de mantenimiento', 'خطط الصيانة', '保养计划', 'メンテナンスプラン', 'Gói bảo trì', '유지보수 플랜'],
/* ── 📲 how they want to hear from us (portal-reach.js) ── */
'📲 How should we keep you updated?': ['📲 ¿Cómo le avisamos?', '📲 كيف تفضّل أن نبقيك على اطلاع؟', '📲 您希望我们如何通知您？', '📲 ご連絡方法をお選びください', '📲 Bạn muốn nhận thông tin cập nhật bằng cách nào?', '📲 어떤 방법으로 소식을 받으시겠어요?'],
'Everything is always here in your portal. Want a text or an e-mail too when something needs you — like an estimate to review and sign?': ['Todo está siempre aquí en su portal. ¿Quiere también un mensaje de texto o un correo cuando algo lo necesite, como un presupuesto para revisar y firmar?', 'كل شيء متوفر دائمًا هنا في بوابتك. هل ترغب أيضًا في رسالة نصية أو بريد إلكتروني عندما يحتاج أمر ما إليك، مثل عرض سعر للمراجعة والتوقيع؟', '所有内容始终都在您的门户中。当有事项需要您处理时（例如需要审阅和签署的报价），您是否也想收到短信或电子邮件？', 'すべての情報はいつでもこのポータルで確認できます。見積書の確認・署名など、ご対応が必要なときに、テキストメッセージやメールでもお知らせしますか？', 'Mọi thứ luôn có sẵn trong cổng của bạn. Bạn có muốn nhận thêm tin nhắn hoặc e-mail khi có việc cần bạn xử lý, chẳng hạn như một báo giá cần xem và ký không?', '모든 내용은 언제나 이 포털에 있습니다. 검토하고 서명할 견적서처럼 고객님의 확인이 필요할 때 문자나 이메일로도 알려 드릴까요?'],
'Text me too': ['Enviarme textos también', 'أرسلوا لي رسالة نصية أيضًا', '也给我发短信', 'テキストメッセージでも受け取る', 'Nhắn tin cho tôi nữa', '문자로도 받기'],
'E-mail me too': ['Enviarme correos también', 'أرسلوا لي بريدًا إلكترونيًا أيضًا', '也给我发电子邮件', 'メールでも受け取る', 'Gửi e-mail cho tôi nữa', '이메일로도 받기'],
'Portal only is fine': ['Solo el portal está bien', 'البوابة وحدها تكفي', '只用门户即可', 'ポータルだけで大丈夫です', 'Chỉ cần cổng là đủ', '포털만으로 충분합니다'],
'Saved — thank you!': ['¡Guardado, gracias!', 'تم الحفظ — شكرًا لك!', '已保存 — 谢谢！', '保存しました。ありがとうございます！', 'Đã lưu — cảm ơn bạn!', '저장되었습니다. 감사합니다!'],
'Not saved — please try again.': ['No se guardó; inténtelo de nuevo.', 'لم يتم الحفظ — يُرجى المحاولة مرة أخرى.', '未保存 — 请重试。', '保存できませんでした。もう一度お試しください。', 'Chưa lưu được — vui lòng thử lại.', '저장되지 않았습니다. 다시 시도해 주세요.'],
'This document is in English.': ['Este documento está en inglés.', 'هذا المستند باللغة الإنجليزية.', '此文件为英文。', 'この書類は英語です。', 'Tài liệu này bằng tiếng Anh.', '이 문서는 영어로 되어 있습니다.']
};
/* ═══ the engine ═══════════════════════════════════════════════════════════════════════════════════════════════════════
   How it works: the portal's code keeps writing English (or its own Spanish). This file looks at every text the page shows
   (text, placeholder, title, aria-label) and, for another language, puts the dictionary's words in its place — the English is
   kept on the element, so switching back (or to another language) is exact. A text that is not in the dictionary stays as it is
   (names, addresses, job names, messages people wrote are never translated). Dates and dollar amounts in a text are re-written
   with Intl in the chosen language (amounts stay US dollars). Legal and contract text is never translated: those blocks carry a
   small note "This document is in English." in the chosen language. Subs (the partner portal) keep portal-app.js's own EN / ES. */
var LANGS = [
  { c: 'en', n: 'English', loc: 'en-US' },
  { c: 'es', n: 'Español', loc: 'es-US' },
  { c: 'ar', n: 'العربية', loc: 'ar-u-nu-latn', rtl: true },
  { c: 'zh', n: '中文（简体）', loc: 'zh-CN' },
  { c: 'ja', n: '日本語', loc: 'ja-JP' },
  { c: 'vi', n: 'Tiếng Việt', loc: 'vi-VN' },
  { c: 'ko', n: '한국어', loc: 'ko-KR' }
];
var COL = { es: 0, ar: 1, zh: 2, ja: 3, vi: 4, ko: 5 };
var KEY = 'gc_portal_lang';
/* legal / contract blocks: never translated; the note goes in front of them */
var LEGAL = '[data-gc-esign],[data-gc-cancel],[data-gc-cancel-copy],label.sel-agree,[data-i18n-legal]';
var SKIP = 'script,style,noscript,template,textarea,code,pre,[contenteditable="true"],[data-i18n-skip],[translate="no"],.gc-i18n-menu,#jobName,#gcPreviewBar,' + LEGAL;
var ATTRS = ['placeholder', 'title', 'aria-label'];

function ls(k, v){ try { if (v === undefined) return localStorage.getItem(k) || ''; if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { return ''; } return ''; }
function byCode(c){ for (var i = 0; i < LANGS.length; i++) if (LANGS[i].c === c) return LANGS[i]; return null; }
function fromBrowser(){
  var list = []; try { list = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || '']); } catch (e) {}
  for (var i = 0; i < list.length; i++) { var p = String(list[i] || '').toLowerCase().split(/[-_]/)[0]; if (byCode(p)) return p; }
  return 'en';
}
function first(){
  var s = ls(KEY); if (byCode(s)) return s;
  if (ls('gc_lang') === 'es') return 'es';   /* chosen with the old EN / ES button */
  return fromBrowser();
}
var LANG = first(), PARTNER = false, MISS = {}, HOOKS = [];

/* ── the dictionary, compiled: exact keys + templates ({x} words, translated too · {name} kept as is · {n} a number · {d} a date · {amt} money) ── */
var EX = {}, TPL = [];
var MON = 'Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?';
var WD = '(?:(?:Mon|Tue|Tues|Wed|Thu|Thur|Thurs|Fri|Sat|Sun)(?:day|sday|nesday|urday)?,? )?';
var DATE_SRC = WD + '(?:' + MON + ')\\.? \\d{1,2}(?:st|nd|rd|th)?(?:,? \\d{4})?(?:(?:,| at)? \\d{1,2}(?::\\d{2})? ?[AaPp]\\.?[Mm]\\.?)?';
var DATE_T = '(?:' + DATE_SRC + '|\\d{4}-\\d{2}-\\d{2})';   /* a {d} in a pattern also takes 2027-01-08 */
var MONEY_SRC = '[−-]?\\$ ?(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d{1,2})?';
var NUM_SRC = '\\d[\\d,]*(?:\\.\\d+)?';
function esc(s){ return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function compile(){
  Object.keys(D).forEach(function(k){
    var v = D[k]; if (!Array.isArray(v)) return;
    if (/\{(x|name|n|d|amt)\d?\}/.test(k)) {
      var names = [], src = esc(k).replace(/\\\{(x|name|n|d|amt)(\d?)\\\}/g, function(m, t, d2){ names.push(t + d2);
        return t === 'n' ? '(' + NUM_SRC + ')' : t === 'd' ? '(' + DATE_T + ')' : t === 'amt' ? '(' + MONEY_SRC + ')' : '(.+?)'; });
      TPL.push({ k: k, re: new RegExp('^' + src + '$'), names: names, v: v, len: k.replace(/\{[a-z]+\d?\}/g, '').length });
    } else EX[k] = v;
  });
  TPL.sort(function(a, b){ return b.len - a.len; });
}

/* ── Intl: dates, money, numbers in the chosen language ── */
function loc(){ var L = byCode(LANG); return L ? L.loc : 'en-US'; }
var MI = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
function iso(t){ return LANG === 'ar' ? '\u2066' + t + '\u2069' : t; }   /* Arabic: a number / amount / date reads left to right inside the line */
function money(n, opt){
  try { return iso(new Intl.NumberFormat(loc(), Object.assign({ style: 'currency', currency: 'USD' }, opt || {})).format(Number(n) || 0)); }
  catch (e) { return '$' + (Number(n) || 0).toFixed(2); }
}
function num(n){ try { return iso(new Intl.NumberFormat(loc()).format(Number(n) || 0)); } catch (e) { return String(n); } }
function date(d, opt){
  if (!(d instanceof Date)) { d = new Date(String(d || '').length === 10 ? d + 'T12:00:00' : d); }
  if (isNaN(d)) return '';
  try { return iso(d.toLocaleDateString(loc(), opt || { month: 'short', day: 'numeric', year: 'numeric' })); } catch (e) { return d.toDateString(); }
}
function dateTime(d, opt){
  if (!(d instanceof Date)) d = new Date(d); if (isNaN(d)) return '';
  try { return iso(d.toLocaleString(loc(), opt || { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })); } catch (e) { return d.toString(); }
}
function fmtDate(s){
  var q = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (q) return date(new Date(+q[1], +q[2] - 1, +q[3], 12));
  var m = new RegExp('^(' + WD.replace(/\?$/, '') + ')?(' + MON + ')\\.? (\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))?(?:(?:,| at)? (\\d{1,2})(?::(\\d{2}))? ?([AaPp])\\.?[Mm]\\.?)?$').exec(s);
  if (!m) return s;
  var mo = MI[m[2].slice(0, 3).toLowerCase()], y = m[4] ? +m[4] : new Date().getFullYear(), hh = m[5] ? +m[5] % 12 + (/p/i.test(m[7]) ? 12 : 0) : 12;
  var d = new Date(y, mo, +m[3], hh, m[6] ? +m[6] : 0), o = { month: 'short', day: 'numeric' };
  if (m[4]) o.year = 'numeric'; if (m[1]) o.weekday = 'short'; if (m[5]) { o.hour = 'numeric'; o.minute = '2-digit'; }
  try { return iso(d.toLocaleString(loc(), o)); } catch (e) { return s; }
}
function fmtMoney(s){
  var neg = /^[−-]/.test(s), v = parseFloat(s.replace(/[^0-9.]/g, '')); if (isNaN(v)) return s;
  var dec = /\.\d/.test(s);
  return money(neg ? -v : v, dec ? null : { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}
var RE_FMT = new RegExp('(' + MONEY_SRC + ')|(\\b' + DATE_SRC + ')(?![\\w])', 'g');
function fmtAll(s){
  if (LANG === 'en' || !/\$|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/.test(s)) return s;
  return s.replace(RE_FMT, function(m, mo, dt){ return mo ? fmtMoney(mo) : fmtDate(dt); });
}

/* ── one text → the chosen language (null: not in the dictionary) ── */
function col(v){ var i = COL[LANG]; return v && i != null && v[i] ? v[i] : null; }
var LEAD = /^[\s\u00a0]*(?:(?:[\u2190-\u2BFF\u2700-\u27BF\u2300-\u23FF\u2600-\u26FF\u3000-\u303F\uFE0F\u200d\u20E3＋✓✔✕×➕›‹•·→←↩↪#]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|\uD83E[\uDC00-\uDFFF])[\s\u00a0]*)+/;
var TAIL = /[\s\u00a0]*(?:[:：.…!?›»→)]|\s)*$/;
function exact(s){
  var v = col(EX[s]); if (v != null) return v;
  var c = s.replace(/\u2019/g, "'"); if (c !== s) { v = col(EX[c]); if (v != null) return v; }
  return null;
}
function tpl(s, depth){
  for (var i = 0; i < TPL.length; i++) {
    var T = TPL[i], m = T.re.exec(s); if (!m) continue;
    var out = col(T.v); if (out == null) continue;
    out = out.replace(/\{(x|name|n|d|amt)(\d?)\}/g, function(all, t, d2){
      var idx = T.names.indexOf(t + d2); if (idx < 0) return all;
      var val = m[idx + 1] == null ? '' : m[idx + 1];
      if (t === 'n') return num(val.replace(/,/g, ''));
      if (t === 'd') return fmtDate(val);
      if (t === 'amt') return fmtMoney(val);
      if (t === 'x') return depth < 3 ? (one(val, depth + 1) || fmtAll(val)) : val;
      return fmtAll(val);
    });
    return out;
  }
  return null;
}
/* the core of a text: leading emoji / symbols and a trailing colon or dots stay where they are */
function core(s, depth){
  s = s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"');
  var v = exact(s); if (v != null) return v;
  var lead = (LEAD.exec(s) || [''])[0], rest = s.slice(lead.length), tail = (TAIL.exec(rest) || [''])[0], mid = rest.slice(0, rest.length - tail.length);
  var C = [[s, '', ''], [rest.trim(), lead, '']];
  if (mid) { C.push([mid, lead, tail]); if (tail.trim()) C.push([mid + tail.trim(), lead, /\s$/.test(tail) ? ' ' : '']); }
  var i;
  for (i = 1; i < C.length; i++) { v = exact(C[i][0]); if (v != null) return C[i][1] + v + C[i][2]; }
  for (i = 0; i < C.length; i++) { if (!C[i][0]) continue; v = tpl(C[i][0], depth || 0); if (v != null) return C[i][1] + v + C[i][2]; }
  return null;
}
function one(s, depth){
  depth = depth || 0;
  var v = core(s, depth); if (v != null) return v;
  /* "A · B · C" (a card's meta line): each part on its own */
  if (s.indexOf(' · ') > -1) {
    var parts = s.split(' · '), hit = false;
    var out = parts.map(function(p){ var r = core(p, depth); if (r != null) { hit = true; return r; } var f = fmtAll(p); if (f !== p) hit = true; return f; });
    if (hit) return out.join(' · ');
  }
  return null;
}
/* the public t(): English in, the chosen language out (never a key name: unknown → the English itself) */
function t(en, vars){
  var s = String(en == null ? '' : en);
  var out = LANG === 'en' || PARTNER ? s : (core(s) || s);
  if (vars) Object.keys(vars).forEach(function(k){ out = out.split('{' + k + '}').join(vars[k]); });
  return out;
}

/* ── the page ── */
function skipEl(el){ try { return !!(el && el.closest && el.closest(SKIP)); } catch (e) { return false; } }
function hasWords(s){ return /[A-Za-z]{2}/.test(s); }
var REV = null;   /* a text already in one of the languages (copied from a translated page) → its English */
function rev(s){
  if (!REV) { REV = {}; Object.keys(EX).forEach(function(k){ EX[k].forEach(function(v){ if (v && v !== k && REV[v] === undefined) REV[v] = k; }); }); }
  if (REV[s] !== undefined) return REV[s];
  /* a pattern with only {name} / {x} parts ("Phiên bản mẫu {name}") → its English with the same parts */
  for (var i = 0; i < TPL.length; i++) {
    var T = TPL[i]; if (T.names.some(function(x){ return !/^(name|x)/.test(x); })) continue;
    T.rev = T.rev || T.v.map(function(v){ if (!v) return null; var nm = []; var src = esc(v).replace(/\\\{(x|name)(\d?)\\\}/g, function(m0, a, d2){ nm.push(a + d2); return '(.+?)'; }); return { re: new RegExp('^' + src + '$'), nm: nm }; });
    for (var j = 0; j < T.rev.length; j++) { var R = T.rev[j]; if (!R) continue; var mm = R.re.exec(s); if (!mm) continue;
      return T.k.replace(/\{(x|name)(\d?)\}/g, function(a0, a, d2){ var ix = R.nm.indexOf(a + d2); return ix < 0 ? a0 : mm[ix + 1]; }); }
  }
  return undefined;
}
/* patch PARTNERES: a sub's portal keeps portal-app.js's own Spanish — "Facturas" / "Mensajes" are not read back as copied text and put back in English */
function doText(n){
  var cur = n.nodeValue;
  if (n.__gcT !== undefined && cur !== n.__gcT) { n.__gcO = cur; }   /* the page changed it since: that is the new English */
  if (n.__gcO === undefined) { if (!hasWords(cur) && !/\$\d|\d{4}/.test(cur)) return; n.__gcO = cur; }
  if (n.__gcO === cur && !PARTNER) { var tt = /^(\s*)([\s\S]*?)(\s*)$/.exec(cur), en0 = tt[2] && rev(tt[2]); if (en0) n.__gcO = tt[1] + en0 + tt[3]; }
  var en = n.__gcO, out = en;
  if (LANG !== 'en' && !PARTNER) {
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(en), body = m[2];
    if (body) {
      var r = one(body);
      if (r == null) { r = fmtAll(body); if (hasWords(body) && r === body) noteMiss(body, n.parentElement); if (LANG === 'ar' && r === body && /^[A-Za-z0-9(#$]/.test(body)) r = '\u2068' + r + '\u2069'; }   /* Arabic: a name / address in Latin letters keeps its own order */
      if (LANG === 'ar') r = r.replace(/(^|[^\u2066\d])((?:\(\d{3}\) ?|\b\d{3}[-.])\d{3}-\d{4}\b)/g, '$1\u2066$2\u2069');   /* and a phone number reads left to right */
      out = m[1] + r + m[3];
    }
  }
  if (cur !== out) n.nodeValue = out;
  n.__gcT = out;
}
function doAttrs(el){
  var A = el.__gcA || (el.__gcA = {});
  for (var i = 0; i < ATTRS.length; i++) {
    var a = ATTRS[i], cur = el.getAttribute(a); if (cur == null) continue;
    if (A[a] && cur !== A[a].t) A[a] = null;
    if (!A[a]) { if (!hasWords(cur)) continue; A[a] = { o: cur, t: cur }; }
    var out = LANG === 'en' || PARTNER ? A[a].o : (one(A[a].o) || A[a].o);
    if (cur !== out) el.setAttribute(a, out);
    A[a].t = out;
  }
}
function noteMiss(s, el){ if (!el || !(el.offsetParent || (el.getClientRects && el.getClientRects().length))) return; MISS[s] = (MISS[s] || 0) + 1; }
var busy = false;
function walk(root){
  if (!root || busy) return;
  busy = true;
  try {
    if (root.nodeType === 3) { if (!skipEl(root.parentElement)) doText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9) return;
    var start = root.nodeType === 9 ? root.body : root; if (!start || skipEl(start)) return;
    var w = document.createTreeWalker(start, 5, { acceptNode: function(x){ if (x.nodeType === 1) return x.matches && x.matches(SKIP) ? 2 : 1; return 1; } });
    var x = start; do {
      if (x.nodeType === 3) doText(x);
      else if (x.nodeType === 1 && (x.hasAttribute('placeholder') || x.hasAttribute('title') || x.hasAttribute('aria-label') || x.__gcA)) doAttrs(x);
    } while ((x = w.nextNode()));
  } finally { busy = false; }
  legalNotes(root.nodeType === 9 ? document.body : root);
}
/* "This document is in English." in front of each legal block (and gone again in English) */
function legalNotes(root){
  if (!root || !root.querySelectorAll) return;
  var on = LANG !== 'en' && !PARTNER, txt = t('This document is in English.');
  var list = [];
  try { if (root.matches && root.matches(LEGAL)) list.push(root); list = list.concat(Array.prototype.slice.call(root.querySelectorAll(LEGAL))); } catch (e) {}
  list.forEach(function(el){
    if (el.parentElement && el.parentElement.closest(LEGAL)) return;   /* one note per block */
    var box = el.closest('.es-item, [data-i18n-legal-box]') || el.parentElement;
    if (!box) return;
    var nt = box.querySelector(':scope > .gc-i18n-legal, :scope > * > .gc-i18n-legal') || (el.previousElementSibling && el.previousElementSibling.classList.contains('gc-i18n-legal') ? el.previousElementSibling : null);
    if (!on) { if (nt) nt.remove(); return; }
    if (nt) { if (nt.textContent !== '🌐 ' + txt) nt.textContent = '🌐 ' + txt; return; }
    nt = document.createElement('div'); nt.className = 'gc-i18n-legal'; nt.setAttribute('data-i18n-skip', '1'); nt.setAttribute('role', 'note'); nt.textContent = '🌐 ' + txt;
    el.parentNode.insertBefore(nt, el);
  });
  /* a list of papers (Documents): one note under its heading — the papers open as written */
  var heads = []; try { if (root.matches && root.matches('[data-i18n-docnote]')) heads.push(root); heads = heads.concat(Array.prototype.slice.call(root.querySelectorAll('[data-i18n-docnote]'))); } catch (e) {}
  heads.forEach(function(hd){
    var nx = hd.nextElementSibling, has = nx && nx.classList.contains('gc-i18n-legal');
    if (!on) { if (has) nx.remove(); return; }
    var want = '🌐 ' + t('Documents open in English, as they were written and signed.');
    if (has) { if (nx.textContent !== want) nx.textContent = want; return; }
    var d = document.createElement('div'); d.className = 'gc-i18n-legal'; d.setAttribute('data-i18n-skip', '1'); d.setAttribute('role', 'note'); d.textContent = want; hd.parentNode.insertBefore(d, hd.nextSibling);
  });
  if (!on) { try { Array.prototype.forEach.call(document.querySelectorAll('.gc-i18n-legal'), function(x){ x.remove(); }); } catch (e) {} }
}
var queued = [], qd = false;
function flush(){ qd = false; var q = queued; queued = []; for (var i = 0; i < q.length; i++) { if (q[i].isConnected !== false) walk(q[i]); } }
function queue(n){ queued.push(n); if (!qd) { qd = true; Promise.resolve().then(flush); } }
var MO = null;
function observe(){
  if (MO || !window.MutationObserver || !document.body) return;
  MO = new MutationObserver(function(list){
    if (busy) return;
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (r.type === 'characterData') { if (r.target.__gcT === undefined || r.target.nodeValue !== r.target.__gcT) queue(r.target); }
      else if (r.type === 'attributes') { var A = r.target.__gcA && r.target.__gcA[r.attributeName]; if (!A || r.target.getAttribute(r.attributeName) !== A.t) queue(r.target); }
      else for (var j = 0; j < r.addedNodes.length; j++) queue(r.addedNodes[j]);
    }
  });
  MO.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
function paintRoot(){
  var L = byCode(PARTNER && LANG !== 'es' ? 'en' : LANG) || LANGS[0], h = document.documentElement;
  h.setAttribute('lang', L.c); h.setAttribute('dir', L.rtl ? 'rtl' : 'ltr');
  if (document.body) document.body.classList.toggle('gc-rtl', !!L.rtl);
}

/* ── the 🌐 picker ── */
function menu(btn){
  var old = document.getElementById('gcLangMenu'); if (old) { old.remove(); btn.setAttribute('aria-expanded', 'false'); return; }
  var m = document.createElement('div'); m.id = 'gcLangMenu'; m.className = 'gc-i18n-menu'; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', t('Language'));
  (PARTNER ? LANGS.filter(function(L){ return L.c === 'en' || L.c === 'es'; }) : LANGS).forEach(function(L){
    var b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitemradio'); b.setAttribute('data-lang', L.c); b.setAttribute('lang', L.c); if (L.rtl) b.setAttribute('dir', 'rtl');
    b.setAttribute('aria-checked', L.c === LANG ? 'true' : 'false'); b.textContent = (L.c === LANG ? '✓ ' : '') + L.n;
    b.addEventListener('click', function(){ m.remove(); btn.setAttribute('aria-expanded', 'false'); set(L.c, { save: true, user: true }); try { btn.focus(); } catch (e) {} });
    m.appendChild(b);
  });
  var r = btn.getBoundingClientRect();
  m.style.top = Math.round(r.bottom + 6 + (window.scrollY || 0)) + 'px';
  if (document.documentElement.dir === 'rtl') m.style.right = Math.max(8, Math.round(window.innerWidth - r.right)) + 'px'; else m.style.left = Math.max(8, Math.round(r.left)) + 'px';
  document.body.appendChild(m); btn.setAttribute('aria-expanded', 'true');
  var cur = m.querySelector('[aria-checked="true"]') || m.firstChild; try { cur.focus(); } catch (e) {}
  m.addEventListener('keydown', function(e){
    var items = Array.prototype.slice.call(m.querySelectorAll('button')), i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { m.remove(); btn.setAttribute('aria-expanded', 'false'); btn.focus(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  });
  setTimeout(function(){ document.addEventListener('click', function off(e){ if (!m.contains(e.target) && e.target !== btn && !btn.contains(e.target)) { m.remove(); btn.setAttribute('aria-expanded', 'false'); } document.removeEventListener('click', off, true); }, true); }, 0);
}
function paintBtn(){
  var b = document.getElementById('langBtn'); if (!b) return;
  var code = PARTNER && LANG !== 'es' ? 'en' : LANG;
  b.textContent = '🌐 ' + code.toUpperCase(); b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('data-lang', code);
  b.setAttribute('aria-label', t('Language') + ': ' + (byCode(code) || LANGS[0]).n);
  b.setAttribute('translate', 'no');
}

/* ── changing the language ── */
function set(code, opt){
  opt = opt || {}; if (!byCode(code)) code = 'en';
  if (PARTNER && code !== 'en' && code !== 'es') code = 'en';
  var was = LANG; LANG = code;
  if (opt.save !== false) { ls(KEY, code); ls('gc_lang', code === 'es' ? 'es' : 'en'); }   /* gc_lang: the old EN / ES that the other portal files read */
  paintRoot(); paintBtn();
  walk(document);
  HOOKS.forEach(function(f){ try { f(code, was, opt); } catch (e) {} });
  return code;
}
function partner(on){ PARTNER = !!on; paintRoot(); paintBtn(); walk(document); }

compile();
paintRoot();
function boot(){ paintRoot(); paintBtn(); walk(document); observe(); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

window.GCI18N = {
  langs: LANGS.map(function(L){ return { code: L.c, name: L.n, rtl: !!L.rtl }; }),
  lang: function(){ return LANG; }, locale: loc, rtl: function(){ return !!(byCode(LANG) || {}).rtl; },
  legacy: function(){ return LANG === 'es' ? 'es' : 'en'; },   /* what portal.html's own EN / ES code uses */
  stored: function(){ return ls(KEY); },
  set: set, t: t, money: money, num: num, date: date, dateTime: dateTime,
  apply: function(root){ walk(root || document); }, partner: partner, menu: menu, paintBtn: paintBtn,
  onChange: function(f){ if (typeof f === 'function') HOOKS.push(f); },
  misses: function(){ return Object.keys(MISS); }, clearMisses: function(){ MISS = {}; },
  has: function(en){ return !!(EX[en] || TPL.some(function(T){ return T.k === en; })); },
  _one: function(s){ return one(s); }
};
})();
