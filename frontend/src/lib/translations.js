/**
 * Kamus terjemahan lengkap Bahasa Indonesia -> Bahasa Inggris & Bahasa Mandarin (中文)
 * untuk seluruh halaman, modal, dialog, tabel, placeholder, dan pesan sistem VMS.
 */
import { EXACT_ID_TO_ZH, PATTERN_ID_TO_ZH } from './translations_zh.js';

export { EXACT_ID_TO_ZH, PATTERN_ID_TO_ZH };

export const EXACT_ID_TO_EN = {
  // === Branding & Navigation / Shell ===
  'profil': 'Profile',
  'profil saya': 'My Profile',
  'dashboard': 'Dashboard',
  'dashboard kunjungan': 'Visits Dashboard',
  'scan barcode': 'Scan Barcode',
  'scan barcode kunjungan': 'Scan Visitor Pass Barcode',
  'scan barcode tamu': 'Scan Visitor Barcode',
  'data kunjungan': 'Visitor Records',
  'kunjungan': 'Visits',
  'data induction she': 'SHE Induction Data',
  'informasi tamu she': 'SHE Induction Data',
  'informasi tamu she (pekerjaan lapangan)': 'SHE Induction Data (Field Work)',
  'generate surat pengantar induksi k3l': 'Generate HSE Induction Cover Letter',
  'laporan': 'Reports',
  'master data': 'Master Data',
  'whatsapp': 'WhatsApp',
  'whatsapp gateway': 'WhatsApp Gateway',
  'notifikasi gateway (whatsapp & email)': 'Notification Gateway (WhatsApp & Email)',
  'manajemen fitur': 'Feature Management',
  'keluar': 'Sign Out',
  'keluar sistem': 'Sign Out',
  'keluar dari sistem': 'Sign Out of System',
  'mode terang': 'Light Mode',
  'mode gelap': 'Dark Mode',
  'qr pendaftaran walk-in': 'Walk-In Registration QR',
  'qr pendaftaran tamu walk-in': 'Walk-In Guest Registration QR',
  'form tamu (publik)': 'Guest Form (Public)',
  'form registrasi tamu': 'Guest Registration Form',
  'registrasi tamu (walk-in)': 'Guest Registration (Walk-In)',
  'menu operasional & administrasi': 'Operations & Administration Menu',
  'informasi akun, nomor whatsapp & ganti kata sandi': 'Account info, WhatsApp number & change password',
  'monitoring & verifikasi safety induction tamu pekerjaan': 'Monitor & verify safety induction for field work visitors',
  'buat & unduh formulir resmi fm-she-36 (pdf)': 'Create & download official FM-SHE-36 form (PDF)',
  'kelola departemen, pengguna & pic internal': 'Manage departments, users & internal PICs',
  'monitor sesi baileys & riwayat pesan otp': 'Monitor Baileys session & OTP message history',
  'role permissions & kontrol modul sistem': 'Role permissions & system module controls',
  'tampilkan & cetak barcode standee untuk tamu': 'Display & print standee QR code for walk-in guests',
  'buka formulir pendaftaran walk-in publik': 'Open public walk-in registration form',
  'memuat aplikasi...': 'Loading application...',
  'akses ditolak': 'Access Denied',
  'buka halaman profil & ganti password': 'Open Profile & Change Password',
  'buka profil': 'Open Profile',
  'buka profil saya': 'Open My Profile',
  'ganti bahasa (id / en)': 'Switch Language (ID / EN / ZH)',
  'ganti bahasa (id / en / zh)': 'Switch Language (ID / EN / ZH)',

  // === Login & Auth ===
  'platform operasional gerbang industri untuk pendaftaran tamu, validasi security, dan pemantauan kunjungan pabrik secara terpadu dan aman.':
    'Integrated industrial gate operations platform for visitor registration, Security validation, and plant visit monitoring.',
  'sistem otentikasi terintegrasi whatsapp gateway & audit log':
    'Authentication System Integrated with WhatsApp Gateway & Audit Log',
  'masuk ke sistem': 'Sign in to system',
  'gunakan akun internal terdaftar.': 'Use your registered internal account.',
  'lupa kata sandi akun anda?': 'Forgot your account password?',
  'tamu datang langsung? daftar kunjungan di sini →': 'Walk-in visitor? Register your visit here →',
  'kembali ke halaman masuk': 'Back to Sign In',
  'nomor whatsapp': 'WhatsApp Number',
  'nomor whatsapp *': 'WhatsApp Number *',
  'nama@cemindo.com, username, atau 0812xxxx': 'name@cemindo.com, username, or 0812xxxx',
  'email, username, atau no. whatsapp': 'Email, username, or WhatsApp number',

  // === Public Scan ===
  'tidak perlu login. arahkan kamera ke barcode tamu dan halaman pass akan terbuka otomatis.':
    'No login required. Point the camera at the visitor barcode and the pass page will open automatically.',
  'kamera belum aktif': 'Camera is not active',
  'aktifkan kamera': 'Start Camera',
  'hentikan kamera': 'Stop Camera',
  'untuk validasi check-in/check-out oleh security, gunakan menu scan barcode setelah login ke sistem.':
    'For Security check-in/check-out validation, use the Scan Barcode menu after signing in to the system.',
  'kamera': 'Camera',
  'kamera belum aktif. tekan “aktifkan kamera”, lalu arahkan ke barcode tamu.':
    'Camera is not active. Press “Start Camera”, then point at the visitor barcode.',
  'atau ketik kode manual': 'Or enter visit code manually',
  'hasil pemindaian akan muncul di sini.': 'Scan results will appear here.',
  'cari': 'Search',

  // === Register (Walk-In) & Companion Identity ===
  'formulir kunjungan tamu': 'Visitor Registration Form',
  'isi data berikut sebelum memasuki kawasan pabrik. petugas security akan memvalidasi kedatangan anda.':
    'Fill in the following details before entering the plant area. Security personnel will validate your arrival.',
  'data tamu': 'Guest Details',
  'tujuan kunjungan': 'Visit Purpose',
  'informasi tambahan': 'Additional Details',
  'email tamu (opsional)': 'Guest Email (Optional)',
  'jika diisi, qr code pass & notifikasi kunjungan juga dikirim ke email ini.':
    'If provided, the QR Code pass & visit notifications will also be sent to this email.',
  'nama@perusahaan.com': 'name@company.com',
  'nama@perusahaan.com (qr pass & notifikasi dikirim ke email ini)':
    'name@company.com (QR pass & notifications will be sent to this email)',
  'area / tujuan aktivitas di kawasan pabrik *': 'Area / Purpose of Activity in Plant Area *',
  'area / kategori aktivitas tamu *': 'Area / Visitor Activity Category *',
  'area kantor (office)': 'Office Area',
  'area pabrik / lapangan': 'Plant / Field Area',
  'wajib induction k3': 'HSE Induction Required',
  'wajib diisi': 'Required',
  'rincian pekerjaan di area pabrik / lapangan *': 'Work Details in Plant / Field Area *',
  'rincian pekerjaan di area pabrik / lapangan:': 'Work Details in Plant / Field Area:',
  'total seluruh orang yang masuk dalam rombongan (min. 1 orang)':
    'Total number of people entering in the group (min. 1 person)',
  'total seluruh orang yang masuk (min. 1 orang)':
    'Total number of people entering (min. 1 person)',
  'opsional jika membawa kendaraan bermotor': 'Optional if arriving with a vehicle',
  'opsional jika membawa kendaraan': 'Optional if arriving with a vehicle',
  'contoh: bp 1234 xx': 'Example: BP 1234 XX',
  'daftar nama seluruh tamu masuk (': 'All Entering Visitors List (',
  'daftar nama seluruh tamu yang hadir (': 'All Attending Visitors List (',
  'orang)': 'People)',
  'tamu 1 (penanggung jawab tamu)': 'Guest 1 (Person in Charge)',
  'tamu 1 (penanggung jawab kunjungan)': 'Guest 1 (Visit Person in Charge)',
  'penanggung jawab • otomatis': 'Person in Charge • Auto',
  '(isi nama lengkap pada form di bagian atas)': '(Enter Full Name in the form above)',
  '(isi nama tamu pada kolom di atas)': '(Enter Guest Name in the field above)',
  'jenis identitas': 'Identity Type',
  'nik ktp / nomor identitas': 'ID Card (NIK) / Identity Number',
  'sebutkan jenis identitas lainnya': 'Specify Other Identity Type',
  'masukkan 16 digit nik ktp': 'Enter 16-digit ID Card (NIK) number',
  'masukkan nomor sim': 'Enter Driver License number',
  'masukkan nomor paspor': 'Enter Passport number',
  'masukkan nomor identitas': 'Enter Identity Number',
  'contoh: kitas, id karyawan, kartu pelajar, dll.': 'Example: KITAS, Employee ID, Student ID, etc.',
  'mengecek data tamu...': 'Checking visitor data...',
  'mengecek data...': 'Checking data...',
  'tamu terdaftar ditemukan': 'Registered Visitor Found',
  'data identitas ditemukan': 'Identity Record Found',
  'tamu terdaftar': 'Registered Visitor',
  '✓ foto ktp otomatis digunakan, tidak perlu foto manual lagi':
    '✓ Saved ID photo is used automatically, no need to retake manually',
  'foto identitas tersedia': 'Identity Photo Available',
  'lihat': 'View',
  'foto ulang': 'Retake',
  'mengambil / mengunggah foto baru untuk tamu ini.': 'Capturing / uploading a new photo for this visitor.',
  '← gunakan foto tersimpan': '← Use Saved Photo',
  'dapat dikoreksi': 'Editable',
  'daftarkan tamu lain': 'Register Another Visitor',
  '← daftarkan tamu lain': '← Register Another Visitor',

  // === Dashboard ===
  'kunjungan 7 hari terakhir': 'Visits in Last 7 Days',
  'tamu per departemen': 'Visitors by Department',
  'hari ini': 'Today',
  'belum ada tamu hari ini.': 'No visitors today yet.',
  'belum ada kunjungan hari ini.': 'No visits today yet.',
  'belum ada kunjungan.': 'No visits yet.',
  'lihat semua →': 'View all →',
  'pribadi / perorangan': 'Personal / Individual',
  'pribadi': 'Personal',
  'departemen': 'Department',
  'masuk:': 'Check-In:',
  'keluar:': 'Check-Out:',
  'memuat dashboard…': 'Loading dashboard…',

  // === Visits Page & Modals ===
  'rincian': 'Details',
  'detail': 'Details',
  'detail kunjungan': 'Visit Details',
  'no. kunjungan': 'Visit No.',
  'nama tamu': 'Visitor Name',
  'nama tamu *': 'Visitor Name *',
  'no. whatsapp tamu *': 'Visitor WhatsApp No. *',
  'no. identitas': 'Identity No.',
  'perusahaan': 'Company',
  'perusahaan / instansi': 'Company / Organization',
  'foto identitas (ktp/sim)': 'Identity Photo (ID Card / License)',
  'lihat foto': 'View Photo',
  'keperluan': 'Purpose',
  'keperluan *': 'Purpose *',
  'area kunjungan': 'Visit Area',
  'rincian kerja': 'Work Details',
  'k3 / tim she': 'HSE / SHE Team',
  'sudah melakukan induction': 'Induction Completed',
  'butuh safety induction (sistem she)': 'Needs Safety Induction (SHE System)',
  'jumlah': 'Count',
  'kendaraan': 'Vehicle',
  'no. polisi': 'License Plate',
  'rencana': 'Schedule',
  'tanggal *': 'Date *',
  'perkiraan jam': 'Expected Time',
  'masuk': 'Check-In',
  'keluar': 'Check-Out',
  'durasi': 'Duration',
  'alasan': 'Reason',
  'halaman': 'Page',
  'dari': 'of',
  'sebelumnya': 'Previous',
  'berikutnya': 'Next',
  'orang': 'people',
  'total': 'Total',
  'buat & kirim': 'Create & Send',
  'buat janji temu': 'New Appointment',
  'simpan perubahan': 'Save Changes',
  'hapus kunjungan': 'Delete Visit',
  'batalkan kunjungan': 'Cancel Visit',

  // === SHE Induction ===
  'daftar tamu pekerjaan pabrik (': 'Plant Field Visitors List (',
  'sesi kunjungan · total': 'visit sessions · Total',
  'tamu)': 'Visitors)',
  'tidak ada data tamu pekerjaan pada filter ini.': 'No field work visitors found for this filter.',
  'cari tamu / instansi / pekerjaan...': 'Search visitor / company / work...',
  'pengaturan notifikasi k3 / she': 'HSE / SHE Notification Settings',
  'nomor whatsapp tujuan notifikasi she (koordinator / grup wa):':
    'SHE Notification WhatsApp Number (Coordinator / WA Group):',
  'email tujuan notifikasi she (opsional):': 'SHE Notification Email (Optional):',
  'contoh: 081234567890 (bisa lebih dari satu, pisahkan koma)':
    'Example: 081234567890 (multiple allowed, comma-separated)',
  'contoh: she.batam@cemindo.com (bisa lebih dari satu, pisahkan koma)':
    'Example: she.batam@cemindo.com (multiple allowed, comma-separated)',
  'simpan pengaturan': 'Save Settings',
  'tutup': 'Close',
  'otomatis terkirim': 'Auto-Sent',
  'belum ada user dengan departemen she.': 'No users registered in SHE department yet.',
  'belum ada kontak': 'No contact info',

  // === Generate Surat Pengantar Induksi K3L (FM-SHE-36) ===
  'isi seluruh data formulir di bawah ini untuk menghasilkan pdf resmi fm-she-36 sesuai format standar.':
    'Fill in all form fields below to generate the official FM-SHE-36 PDF in the exact standard format.',
  'isi otomatis dari kunjungan vms': 'Auto-Fill from VMS Visit',
  'opsional — pilih kunjungan untuk mengisi tabel peserta otomatis.':
    'Optional — select a visit to automatically populate the participant table.',
  '— pilih data kunjungan (atau isi manual di bawah) —':
    '— Select a visit record (or fill manually below) —',
  '1. tujuan & kategori peserta induksi': '1. Destination & Induction Participant Category',
  'kepada: she section site': 'To: SHE Section Site',
  'contoh: plant batam': 'Example: Plant Batam',
  'kategori peserta': 'Participant Category',
  '(yang tidak dipilih akan otomatis dicoret pada pdf)':
    '(Unselected items will be automatically struck through on the PDF)',
  'tambah baris': 'Add Row',
  'hapus': 'Delete',
  'nama': 'Name',
  'nama lengkap peserta': 'Participant full name',
  'nama perusahaan / instansi': 'Company / organization name',
  'jabatan': 'Position / Title',
  'contoh: teknisi / helper': 'Example: Technician / Helper',
  'area kerja': 'Work Area',
  'contoh: area packer / silo': 'Example: Packer Area / Silo',
  'nama pengawas': 'Supervisor Name',
  'nama pic / pengawas': 'PIC / supervisor name',
  'status karyawan (kontrak/permanent/thl/lain2)': 'Employment Status (Contract/Permanent/Daily/Other)',
  'kontrak / permanent / thl / lain2': 'Contract / Permanent / Daily / Other',
  'ket (keterangan)': 'Remarks',
  'keterangan tambahan / rincian pekerjaan': 'Additional remarks / work details',
  '3. apd yang perlu disediakan': '3. Required PPE (Personal Protective Equipment)',
  'safety helmet — jumlah': 'Safety Helmet — Quantity',
  'contoh: 5 pcs': 'Example: 5 pcs',
  'safety shoes — jumlah & ukuran': 'Safety Shoes — Quantity & Sizes',
  'contoh: 3 pasang (uk. 40, 42, 43)': 'Example: 3 pairs (Sizes 40, 42, 43)',
  'apd lain — jumlah / keterangan': 'Other PPE — Quantity / Details',
  'contoh: 5 rompi high-vis, 5 kacamata safety': 'Example: 5 High-Vis Vests, 5 Safety Glasses',
  '4. lampiran dokumen & pengesahan': '4. Supporting Documents & Authorization',
  'dokumen terkait terlampir': 'Attached Supporting Documents',
  '(yang tidak dipilih otomatis dicoret pada pdf)':
    '(Unselected items will be automatically struck through on the PDF)',
  'kota': 'City',
  'tanggal surat': 'Letter Date',
  'dibuat oleh (hcga dept.)': 'Prepared by (HCGA Dept.)',
  'nama petugas hcga (opsional)': 'HCGA officer name (optional)',
  'tanda tangan hcga dept.': 'HCGA Dept. Signature',
  'attach ttd hcga (png/jpg)': 'Attach HCGA Signature (PNG/JPG)',
  'mengetahui (she dept.)': 'Acknowledged by (SHE Dept.)',
  'nama petugas she (opsional)': 'SHE officer name (optional)',
  'tanda tangan she dept.': 'SHE Dept. Signature',
  'attach ttd she (png/jpg)': 'Attach SHE Signature (PNG/JPG)',
  'karyawan baru': 'New Employee',
  'mutasi': 'Transfer',
  'subcont': 'Subcontractor',
  'tamu': 'Visitor',
  'dll': 'Others',
  'surat tugas': 'Assignment Letter',
  'surat kesepakatan kerja': 'Work Agreement',
  'berkas lamaran': 'Application File',
  'surat keterangan sehat': 'Health Certificate',
  'hasil ekspor menggunakan template resmi': 'Exported file uses the official template',
  'sehingga tata letak, header, tabel, dan catatan kaki sama persis 100%.':
    'so layout, header, table, and footer match 100% identically.',
  'unduh pdf': 'Download PDF',

  // === Reports ===
  'semua': 'All',
  'menunggu validasi': 'Pending Validation',
  'menunggu induction': 'Waiting Induction',
  'di dalam pabrik': 'Inside Plant',
  'selesai': 'Completed',
  'ditolak': 'Rejected',
  'dibatalkan': 'Cancelled',
  'orang tamu /': 'visitors /',
  'sesi kunjungan)': 'visit sessions)',
  'menit': 'mins',

  // === Master Data ===
  'total pengguna / pic:': 'Total Users / PICs:',
  'nonaktifkan': 'Deactivate',
  'aktifkan': 'Activate',
  'kode': 'Code',
  'nama departemen': 'Department Name',
  'tambah departemen': 'Add Department',
  'bulk import excel': 'Bulk Import Excel',
  'nama lengkap': 'Full Name',
  'kata sandi': 'Password',
  'minimal 6 karakter': 'Minimum 6 characters',
  'dapat menerima tamu (pic)': 'Can Receive Visitors (PIC)',
  'tidak ada departemen': 'No Department',
  'belum ada departemen.': 'No departments yet.',
  'departemen tidak ditemukan.': 'No matching department found.',
  'belum ada pengguna.': 'No users yet.',
  'belum ada data pengguna atau pic.': 'No user or PIC data yet.',
  'pengguna atau pic tidak ditemukan.': 'No matching user or PIC found.',
  'cari nama atau kode departemen...': 'Search department name or code...',
  'cari nama, username, email, departemen, role, wa...': 'Search name, username, email, department, role, WA...',
  'bersihkan pencarian': 'Clear search',

  // === WhatsApp & Email Gateway ===
  'status koneksi': 'Connection Status',
  'perangkat aktif': 'Active Device',
  'buka whatsapp di hp → perangkat tertaut → tautkan perangkat, lalu scan qr ini.':
    'Open WhatsApp on phone → Linked Devices → Link a Device, then scan this QR code.',
  'qr diperbarui otomatis setiap ±20 detik.': 'QR refreshes automatically every ±20 seconds.',
  'menunggu qr dari server…': 'Waiting for QR from server…',
  'nomor-nomor ini menerima laporan setiap tamu masuk dan keluar.':
    'These contacts receive automatic reports whenever visitors check in and check out.',
  'belum ada penerima terdaftar.': 'No recipients registered yet.',
  'tambah': 'Add',
  'whatsapp (62812…)': 'WhatsApp (62812…)',
  'email (opsional)': 'Email (optional)',
  'notifikasi email (smtp)': 'Email Notification (SMTP)',
  'pengiriman notifikasi otomatis via email (gmail smtp).':
    'Automatic notification delivery via Email (Gmail SMTP).',
  'aktif & terhubung': 'Active & Connected',
  'nonaktif': 'Disabled',
  'belum terhubung': 'Disconnected',
  'verifikasi smtp': 'Verify SMTP',
  'email tujuan uji coba…': 'Test recipient email…',
  'pesan uji coba email': 'Test email message',
  'kirim email tes': 'Send Test Email',
  'nomor tujuan (0812…)': 'Recipient number (0812…)',
  'kirim': 'Send',
  'muat ulang': 'Reload',
  'belum ada riwayat pengiriman.': 'No delivery history yet.',
  'waktu': 'Time',
  'kanal': 'Channel',
  'tipe': 'Type',
  'penerima': 'Recipient',
  'keterangan': 'Description',
  'notifikasi otomatis dikirim saat tamu check-in (barcode check-out ke tamu, info ke pic dan management) dan saat check-out (konfirmasi ke tamu, pic, dan management). pastikan sesi whatsapp selalu terhubung.':
    'Automatic notifications are sent on guest check-in (checkout barcode to guest, alert to PIC and management) and check-out (confirmation to guest, PIC, and management). Ensure WhatsApp and Email remain connected.',

  // === Feature Management ===
  'atur halaman dan aksi yang boleh dipakai tiap user. fitur baru otomatis muncul di daftar ini.':
    'Configure which pages and actions each user can access. New features appear here automatically.',
  'fitur ·': 'features ·',
  'user': 'users',
  'simpan': 'Save',
  'batal': 'Cancel',
  'bawaan role:': 'Role default:',
  '· role ini termasuk': '· included in this role',
  '· tidak di role ini': '· not in this role',
  'terkunci': 'locked',
  'cari nama / email / role': 'Search name / email / role',
  'perubahan berlaku saat user memuat ulang halaman atau login kembali. menu dan tombol mengikuti hak fitur ini, dan server tetap memvalidasi setiap aksi.':
    'Changes take effect when the user reloads or logs back in. Menus and buttons follow these permissions, and the server validates every action.',
  // Backend feature catalog descriptions (returned by /api/features)
  'ringkasan statistik & kunjungan terbaru.': 'Statistics summary & latest visits.',
  'halaman pemindai barcode untuk validasi masuk/keluar.': 'Barcode scanner page for entry/exit validation.',
  'daftar seluruh kunjungan beserta detailnya.': 'List of all visits and their full details.',
  'rekap kunjungan per periode.': 'Visit summary reports by date period.',
  'kelola departemen, user, dan pic.': 'Manage departments, users, and PICs.',
  'status sesi whatsapp, log notifikasi, dan penerima management.':
    'WhatsApp session status, notification logs, and management recipients.',
  'papan pemantauan dan verifikasi safety induction tamu pekerjaan pabrik.':
    'Monitoring and verification board for plant work visitor safety induction.',
  'membuat dan mengunduh surat pengantar induksi k3l resmi (fm-she-36) dalam format pdf.':
    'Create and download official HSE Induction Cover Letters (FM-SHE-36) in PDF format.',
  'melakukan konfirmasi verifikasi bahwa tamu telah selesai safety induction.':
    'Confirm and verify that a visitor has completed Safety Induction.',
  'halaman pengaturan hak fitur untuk seluruh user.': 'Feature access control settings for all users.',
  'membuat kunjungan baru / pra-registrasi tamu.': 'Create new visits / pre-register visitors.',
  'edit data kunjungan': 'Edit visit data',
  'mengubah data tamu, departemen, pic, jadwal, dan status kunjungan.':
    'Modify guest details, department, PIC, schedule, and visit status.',
  'hapus data kunjungan': 'Delete visit data',
  'menghapus kunjungan beserta token barcode-nya secara permanen.':
    'Permanently delete a visit along with its barcode tokens.',
  'membatalkan kunjungan yang belum check-in.': 'Cancel a visit that has not checked in yet.',
  'unduh laporan csv': 'Download Excel/CSV report',
  'mengekspor data kunjungan ke berkas csv.': 'Export visit records to spreadsheet file.',
  'verifikasi safety induction': 'Verify Safety Induction',

  // === Blasting WA & Email ===
  'kirim ke nomor hp/whatsapp pic & user yang terdaftar.': 'Send to registered PIC & user WhatsApp numbers.',
  'kirim ke alamat email masing-masing pic & user.': 'Send to each PIC & user email address.',
  'acak ulang': 'Regenerate',
  'generate baru (acak)': 'Generate New (Random)',
  'password sama': 'Same Password',
  'tanpa reset': 'No Reset',
  'terapkan & reset password user saat dikirim': 'Apply & reset user password upon sending',
  'batal pilih': 'Deselect All',
  'semua role': 'All Roles',
  'semua departemen': 'All Departments',
  'hanya tampilkan user aktif': 'Show active users only',
  'cari nama, username, email, atau no. hp...': 'Search name, username, email, or phone...',
  'kosongkan': 'Clear',
  'variabel otomatis:': 'Auto variables:',
  'isi pesan whatsapp': 'WhatsApp Message Content',
  'subjek email': 'Email Subject',
  'isi pesan email': 'Email Message Content',
  'pratinjau hasil pesan per user': 'Message Preview per User',
  'blasting berhasil masuk antrian pengiriman!': 'Blast queued for delivery successfully!',

  // === Gerbang POS Masuk ===
  'gerbang pos masuk *': 'Entry Gate *',
  'gerbang pos masuk': 'Entry Gate',
  'others': 'Others',
  'masukkan nama gerbang / pos masuk...': 'Enter gate / entry post name...',
  'nama gerbang pos masuk (others) wajib diisi.': 'Custom entry gate name (Others) is required.',
  'total 7 hari:': '7-day total:',
  'foto identitas (ktp/sim) sudah tersimpan & terverifikasi secara aman di sistem.':
    'ID photo (KTP/SIM) is securely stored and verified in the system.',
  'riwayat kunjungan terakhir': 'Last Visit History',
  'keperluan terakhir:': 'Last Purpose:',
  'check-in berhasil · ini barcode check-out anda': 'Check-In Successful · Here Is Your Check-Out Barcode',
  'simpan qr check-out ke hp / galeri': 'Save Check-Out QR to Phone / Gallery',
  'barcode check-out tamu': 'Guest Check-Out Barcode',
  'qr check-out tamu (tunjukkan / screenshot)': 'Guest Check-Out QR (Show / Screenshot)',
  'simpan qr check-out': 'Save Check-Out QR',
  'nonaktifkan semua': 'Disable All',
  'aktifkan semua': 'Enable All',

  // === Profile ===
  'dapat digunakan sebagai alternatif login.': 'Can be used as an alternative login identifier.',
  'digunakan untuk menerima otp & notifikasi sistem.': 'Used to receive OTPs & system notifications.',
  'hak akses ini ditentukan oleh peran (': 'These permissions are determined by your role (',
  ') dan konfigurasi khusus oleh administrator.': ') and custom overrides by Administrator.',
  'nama personel': 'Personnel name',
  'username (opsional)': 'username (optional)',
  'masukkan kata sandi lama': 'Enter current password',
  'ulangi kata sandi baru': 'Repeat new password',

  // === Dialogs & Confirmations ===
  'konfirmasi keluar': 'Confirm Sign Out',
  'apakah anda yakin ingin keluar dari sistem visitor management?':
    'Are you sure you want to sign out of the Visitor Management System?',
  'ya, keluar': 'Yes, Sign Out',
  'konfirmasi tindakan': 'Confirm Action',
  'restart gateway whatsapp': 'Restart WhatsApp Gateway',
  'ya, restart': 'Yes, Restart',
  'putuskan sesi whatsapp': 'Disconnect WhatsApp Session',
  'ya, putuskan sesi': 'Yes, Disconnect',
  'hapus penerima notifikasi': 'Delete Notification Recipient',
  'ya, hapus': 'Yes, Delete',
  'akun developer (dev) selalu memiliki akses penuh': 'Developer (DEV) account always has full access',
  'akun superuser tidak dapat dihapus': 'Superuser account cannot be deleted',
  'developer (superuser)': 'Developer (Superuser)',
  'semen merah putih · sistem konfirmasi': 'Semen Merah Putih · Confirmation System',

  // === Standee QR Walk-In ===
  'registrasi tamu • walk-in': 'Guest Registration • Walk-In',
  'scan untuk daftar kunjungan': 'SCAN TO REGISTER YOUR VISIT',
  'pindai qr code di bawah menggunakan kamera smartphone anda untuk mengisi formulir kedatangan sebelum memasuki area pabrik.':
    'Scan the QR Code below using your smartphone camera to fill out the arrival form before entering the plant area.',
  '1. scan qr': '1. Scan QR',
  'buka kamera hp atau google lens': 'Open phone camera or Google Lens',
  '2. isi data': '2. Fill Form',
  'lengkapi data diri & tujuan kunjungan': 'Complete your details & visit purpose',
  '3. tunjukkan': '3. Show Pass',
  'tunjukkan pass ke petugas security': 'Show your pass to Security officer',
  'pos keamanan / security gate': 'Security Gate / Guard Post'
};

/**
 * Pola dinamis (Regex) untuk teks yang mengandung angka, nama, atau parameter.
 */
export const PATTERN_ID_TO_EN = [
  [/^Tamu\s+(\d+)\s+\(Nama Lengkap Rekan\)$/i, 'Guest $1 (Companion Full Name)'],
  [/^Rekan Tamu\s+(\d+)$/i, 'Companion $1'],
  [/^Masukkan nama lengkap rekan tamu ke-(\d+)$/i, 'Enter full name of companion guest #$1'],
  [/^Peserta\s+#(\d+)$/i, 'Participant #$1'],
  [/^2\.\s+Daftar Peserta Induksi K3L\s+\((\d+)\s+Orang\)$/i, '2. HSE Induction Participants List ($1 People)'],
  [/^Daftar Rombongan Tamu\s+\((\d+)\s+Orang\):?$/i, 'Visitor Group List ($1 People):'],
  [/^Daftar Nama Seluruh Tamu Masuk\s+\((\d+)\s+Orang\)$/i, 'All Entering Visitors List ($1 People)'],
  [/^Daftar Nama Seluruh Tamu Yang Hadir\s+\((\d+)\s+Orang\)$/i, 'All Attending Visitors List ($1 People)'],
  [/^Edit Kunjungan\s+(.+)$/i, 'Edit Visit $1'],
  [/^(\d+)\s+orang$/i, '$1 people'],
  [/^(\d+)\s+Tamu$/i, '$1 Visitors'],
  [/^(\d+)\s+sesi kedatangan$/i, '$1 arrival sessions'],
  [/^(\d+)\s+sesi selesai verifikasi$/i, '$1 verified sessions'],
  [/^(\d+)\s+sesi belum induction$/i, '$1 uninducted sessions'],
  [/^Staf \/ Petugas Terdaftar di Departemen SHE\s+\((\d+)\)$/i, 'Registered Staff / Officers in SHE Department ($1)'],
  [/^Koneksi terputus:\s*(.+)$/i, 'Connection lost: $1'],
  [/^No\.\s+Identitas:\s*(.+)$/i, 'ID No.: $1'],
  [/^(\d+)\s+jam\s+(\d+)\s+menit$/i, '$1 hr $2 min'],
  [/^Rekan Rombongan\s+\((\d+)\/(\d+)\)$/i, 'Group Companion ($1/$2)']
];

function translateWithMap(raw, exactMap, patternList) {
  if (!raw || typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  if (!trimmed) return raw;

  const lower = trimmed.toLowerCase();
  let translated = null;

  if (exactMap[lower]) {
    translated = exactMap[lower];
  } else {
    for (const [regex, replacement] of patternList) {
      if (regex.test(trimmed)) {
        translated = trimmed.replace(regex, replacement);
        break;
      }
    }
  }

  if (!translated) return raw;

  // Pertahankan leading/trailing whitespace asli agar spasi antar node JSX tidak hilang
  const lead = raw.match(/^\s*/)?.[0] || '';
  const trail = raw.match(/\s*$/)?.[0] || '';
  return `${lead}${translated}${trail}`;
}

export function translatePhraseIdToEn(raw) {
  return translateWithMap(raw, EXACT_ID_TO_EN, PATTERN_ID_TO_EN);
}

export function translatePhraseIdToZh(raw) {
  return translateWithMap(raw, EXACT_ID_TO_ZH, PATTERN_ID_TO_ZH);
}

export function translatePhrase(raw, lang) {
  if (lang === 'en') return translatePhraseIdToEn(raw);
  if (lang === 'zh') return translatePhraseIdToZh(raw);
  return raw;
}
