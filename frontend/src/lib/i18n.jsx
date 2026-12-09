import React, { createContext, useContext, useState, useEffect } from 'react';
import { EXACT_ID_TO_EN, translatePhraseIdToEn } from './translations.js';

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE']);
const ATTRS_TO_TRANSLATE = ['placeholder', 'title', 'aria-label'];
const originalTextMap = new WeakMap();
const originalAttrMap = new WeakMap();

function shouldSkipElement(el) {
  if (!el) return true;
  if (SKIP_TAGS.has(el.tagName)) return true;
  if (el.closest?.('[data-no-translate="true"]')) return true;
  return false;
}

function applyDomTranslation(root, lang) {
  if (!root) return;

  // 1. Text Nodes
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const parent = node.parentElement;
    if (shouldSkipElement(parent)) continue;

    if (lang === 'en') {
      const current = node.nodeValue || '';
      if (!current.trim()) continue;
      // Simpan teks asli ID sebelum diterjemahkan (atau perbarui jika React mengganti konten)
      let orig = originalTextMap.get(node);
      if (orig === undefined) {
        const next = translatePhraseIdToEn(current);
        if (next !== current) {
          originalTextMap.set(node, current);
          node.nodeValue = next;
        }
      } else {
        const expectedEn = translatePhraseIdToEn(orig);
        if (current !== expectedEn) {
          // React baru saja memperbarui node ini dengan teks baru
          const next = translatePhraseIdToEn(current);
          if (next !== current) {
            originalTextMap.set(node, current);
            node.nodeValue = next;
          } else {
            originalTextMap.delete(node);
          }
        }
      }
    } else {
      const orig = originalTextMap.get(node);
      if (orig !== undefined) {
        node.nodeValue = orig;
        originalTextMap.delete(node);
      }
    }
  }

  // 2. Attributes (placeholder, title, aria-label)
  const elements = root.querySelectorAll?.('[placeholder], [title], [aria-label]') || [];
  elements.forEach((el) => {
    if (shouldSkipElement(el)) return;
    let saved = originalAttrMap.get(el);

    for (const attr of ATTRS_TO_TRANSLATE) {
      if (!el.hasAttribute(attr)) continue;
      const val = el.getAttribute(attr) || '';
      if (lang === 'en') {
        if (!saved) saved = {};
        if (saved[attr] === undefined) {
          const next = translatePhraseIdToEn(val);
          if (next !== val) {
            saved[attr] = val;
            originalAttrMap.set(el, saved);
            el.setAttribute(attr, next);
          }
        } else {
          const expectedEn = translatePhraseIdToEn(saved[attr]);
          if (val !== expectedEn) {
            const next = translatePhraseIdToEn(val);
            if (next !== val) {
              saved[attr] = val;
              el.setAttribute(attr, next);
            } else {
              delete saved[attr];
            }
          }
        }
      } else if (saved && saved[attr] !== undefined) {
        el.setAttribute(attr, saved[attr]);
        delete saved[attr];
      }
    }
  });
}

const DICTIONARY = {
  id: {
    // Navigation & Shell
    'nav.dashboard': 'Dashboard',
    'nav.scan': 'Scan Barcode',
    'nav.visits': 'Data Kunjungan',
    'nav.visits_short': 'Kunjungan',
    'nav.she': 'Data Induction SHE',
    'nav.induction_letter': 'Generate Surat Pengantar Induksi K3L',
    'nav.reports': 'Laporan',
    'nav.master': 'Master Data',
    'nav.whatsapp': 'WhatsApp Gateway',
    'nav.features': 'Manajemen Fitur',
    'nav.profile': 'Profil Saya',
    'nav.profile_short': 'Profil',
    'nav.logout': 'Keluar Sistem',
    'nav.logout_btn': 'Keluar Sistem',
    'nav.register_guest': 'Registrasi Tamu (Walk-in)',
    'nav.mode_light': 'Mode Terang',
    'nav.mode_dark': 'Mode Gelap',

    // App Branding
    'app.title': 'Semen Merah Putih',
    'app.subtitle': 'Visitor Management · Batam',
    'app.welcome': 'Selamat Datang',
    'app.install': 'Install Aplikasi',
    'app.install_prompt': 'Pasang aplikasi VMS di perangkat Anda untuk akses cepat seperti aplikasi native.',

    // Common Actions
    'action.save': 'Simpan',
    'action.cancel': 'Batal',
    'action.delete': 'Hapus',
    'action.edit': 'Ubah',
    'action.add': 'Tambah',
    'action.search': 'Cari...',
    'action.filter': 'Filter',
    'action.export': 'Unduh Laporan Excel (.xlsx)',
    'action.close': 'Tutup',
    'action.back': 'Kembali',
    'action.refresh': 'Segarkan',
    'action.confirm': 'Konfirmasi',
    'action.apply': 'Terapkan',
    'action.reset': 'Reset',
    'action.change_photo': 'Ganti Foto',
    'action.retake_photo': 'Foto Ulang',
    'action.open_camera': 'Buka Kamera Langsung',
    'action.choose_file': 'Pilih dari File / Galeri',

    // Modul Data Induction SHE
    'she.title': 'Data Induction SHE',
    'she.subtitle': 'Papan pemantauan dan verifikasi Safety Induction K3 bagi tamu pekerjaan pabrik',
    'she.total_work': 'Total Tamu Pekerjaan',
    'she.inducted': 'Sudah di Induction',
    'she.pending_induction': 'Butuh di Induction',
    'she.active_in_plant': 'Sedang Aktif di Pabrik',
    'she.today_work': 'Tamu Pekerjaan Hari Ini',
    'she.waiting_entry': 'Menunggu Masuk',
    'she.office_today': 'Tamu Office Hari Ini',
    'she.headcount_active': 'Headcount aktif di lapangan',
    'she.waiting_desc': 'Terjadwal / belum check-in',
    'she.office_desc': 'Tanpa pekerjaan fisik (no induction)',
    'she.tab_active': 'Sedang di Pabrik',
    'she.tab_pending': 'Butuh Induction',
    'she.tab_inducted': 'Sudah Induction',
    'she.tab_today': 'Hari Ini',
    'she.tab_waiting': 'Menunggu Masuk',
    'she.tab_all': 'Semua Riwayat',
    'she.col_visit_no': 'No. Kunjungan',
    'she.col_guest_team': 'Nama Tamu & Rombongan',
    'she.col_company': 'Instansi',
    'she.col_pic_dept': 'PIC & Departemen',
    'she.col_work_desc': 'Pekerjaan Lapangan',
    'she.col_status': 'Status Tamu',
    'she.col_induction': 'Induction K3',
    'she.col_action': 'Aksi',
    'she.btn_settings': 'Pengaturan WA SHE',
    'she.btn_mark_inducted': 'Sudah di Induction',
    'she.btn_mark_pending': 'Ubah ke Belum Induction',
    'she.btn_inducted_done': 'Ter-Induction',
    'she.btn_finish_induction': 'Induction Selesai',
    'she.badge_inducted': 'Sudah di Induction',
    'she.badge_needs_induction': 'Butuh Induction SHE',
    'she.btn_detail_copy': 'Detail & Salin',
    'she.btn_send_wa': 'Kirim WA',
    'she.btn_detail': 'Detail',

    // Common Words
    'common.visitors': 'Tamu',
    'common.sessions': 'sesi kedatangan',
    'common.sessions_done': 'sesi selesai verifikasi',
    'common.sessions_pending': 'sesi belum induction',
    'common.people': 'orang',
    'common.status': 'Status',
    'common.in': 'Masuk',
    'common.out': 'Keluar',

    // Pass & Scan Security
    'pass.checkin_btn': 'KONFIRMASI CHECK-IN (TAMU MASUK)',
    'pass.checkout_btn': 'KONFIRMASI CHECK-OUT (TAMU KELUAR)',
    'pass.area_office': 'Area Kantor (Office)',
    'pass.area_plant': 'Area Pabrik / Lapangan',
    'pass.k3_notice_title': 'Perlu Safety Induction Tim SHE',
    'pass.k3_notice_desc': 'Tamu memiliki agenda pekerjaan di area operasional pabrik. Silakan ikuti Safety Induction bersama Tim K3 / SHE sebelum memulai pekerjaan.',
    'pass.k3_inducted_title': 'Sudah Melakukan Safety Induction SHE',
    'pass.k3_inducted_desc': 'Tamu telah diverifikasi dan menyelesaikan Safety Induction K3 bersama Tim SHE.',

    // Auth & Login
    'login.title': 'Masuk ke sistem',
    'login.subtitle': 'Gunakan akun internal yang telah terdaftar.',
    'login.identifier_label': 'Email / Username / No. HP',
    'login.identifier_placeholder': 'nama@cemindo.com, username, atau 0812xxxx',
    'login.password_label': 'Kata Sandi',
    'login.password_placeholder': '••••••••',
    'login.btn_submit': 'Masuk ke Sistem',
    'login.submitting': 'Memproses...',
    'login.forgot_password': 'Lupa kata sandi akun Anda?',
    'login.guest_prompt': 'Tamu tanpa janji? Daftarkan kunjungan Anda di sini →',
    'login.tab_all': 'Fleksibel (Semua)',
    'login.tab_email': 'Email',
    'login.tab_username': 'Username',
    'login.tab_phone': 'Nomor WhatsApp',

    // Forgot Password
    'forgot.title': 'Lupa Kata Sandi',
    'forgot.desc': 'Masukkan Email, Username, atau No. WhatsApp Anda. Kode verifikasi OTP akan dikirimkan langsung ke nomor WhatsApp terdaftar.',
    'forgot.btn_send_otp': 'Kirim Kode OTP ke WhatsApp',
    'forgot.otp_label': 'Kode OTP 6 Digit',
    'forgot.otp_placeholder': '123456',
    'forgot.new_password_label': 'Kata Sandi Baru (Min. 6 Karakter)',
    'forgot.confirm_password_label': 'Konfirmasi Kata Sandi Baru',
    'forgot.btn_verify_reset': 'Verifikasi OTP & Pasang Sandi Baru',
    'forgot.back_to_login': 'Kembali ke Halaman Masuk',

    // Profile Page
    'profile.title': 'Profil Pengguna',
    'profile.subtitle': 'Kelola informasi akun Anda dan perbarui kata sandi secara mandiri.',
    'profile.info_card': 'Informasi Pribadi',
    'profile.name': 'Nama Lengkap',
    'profile.username': 'Username',
    'profile.email': 'Alamat Email',
    'profile.phone': 'Nomor WhatsApp',
    'profile.role': 'Peran Sistem (Role)',
    'profile.department': 'Departemen',
    'profile.security_card': 'Ubah Kata Sandi',
    'profile.current_password': 'Kata Sandi Saat Ini',
    'profile.new_password': 'Kata Sandi Baru',
    'profile.confirm_password': 'Ulangi Kata Sandi Baru',
    'profile.btn_update_info': 'Simpan Perubahan Profil',
    'profile.btn_change_password': 'Perbarui Kata Sandi',
    'profile.active_features': 'Hak Fitur yang Anda Miliki',

    // Statuses
    'status.WAITING_VALIDATION': 'Menunggu Validasi',
    'status.APPROVED': 'Terjadwal',
    'status.CHECKED_IN': 'Di Dalam Pabrik',
    'status.CHECKED_OUT': 'Selesai',
    'status.REJECTED': 'Ditolak',
    'status.CANCELLED': 'Dibatalkan',
    'type.WALK_IN': 'Walk-In',
    'type.PRE_REGISTERED': 'Janji Temu',

    // Form Registration
    'register.title': 'Formulir Kunjungan Tamu',
    'register.subtitle': 'Isi data berikut sebelum memasuki kawasan pabrik. Petugas Security akan memvalidasi kedatangan Anda.',
    'register.badge': 'Pendaftaran Tamu',
    'register.section_guest': 'Data Tamu',
    'register.section_purpose': 'Tujuan Kunjungan',
    'register.section_other': 'Informasi Tambahan',
    'register.full_name': 'Nama Lengkap (sesuai KTP) *',
    'register.phone': 'Nomor WhatsApp *',
    'register.phone_hint': 'Barcode & notifikasi dikirim ke nomor ini.',
    'register.identity_photo': 'Foto Identitas (KTP/SIM/Paspor) *',
    'register.identity_photo_desc': 'Wajib melampirkan foto KTP, SIM, atau Paspor yang jelas.',
    'register.identity_number': 'No. Identitas (KTP/SIM/Paspor) *',
    'register.identity_number_hint': '',
    'register.company': 'Perusahaan / Instansi *',
    'register.company_placeholder': '',
    'register.identity_placeholder': '',
    'register.department': 'Departemen Tujuan *',
    'register.pic': 'PIC / Orang yang Dituju *',
    'register.purpose': 'Keperluan Kunjungan *',
    'register.purpose_placeholder': '',
    'register.visitors_count': 'Jumlah Orang',
    'register.vehicle_plate': 'Nomor Polisi Kendaraan',
    'register.btn_submit': 'Kirim & Dapatkan Barcode',
    'register.submitting': 'Mengirim formulir…',
    'register.required_tag': 'Wajib Diisi',
    'register.can_edit': 'Dapat Dikoreksi',
    'register.photo_btn_camera': 'Buka Kamera Langsung',
    'register.photo_btn_file': 'Pilih dari File / Galeri',
    'register.photo_hint': 'Foto KTP, SIM, atau Paspor asli yang jelas dan tidak buram.',
    'register.retake_photo': 'Foto Ulang',
    'register.change_file': 'Ganti File',
    'register.delete_photo': 'Hapus',
    'register.photo_saved': 'Foto berhasil disimpan. Silakan isi nomor identitas Anda pada kolom di bawah.',
    'register.photo_blur_warn': 'Foto terlihat agak buram — disarankan Foto Ulang agar identitas terbaca jelas.',
    'register.induction_required_title': 'Wajib Safety Induction K3 (Tim SHE)',
    'register.induction_required_desc': 'Karena Anda akan melakukan pekerjaan di area pabrik/lapangan, Anda WAJIB melaksanakan Safety Induction K3 oleh Tim SHE terlebih dahulu. Selama belum di-induction oleh Tim SHE, Anda DILARANG untuk mulai bekerja.',
    'register.work_plan_label': 'Rencana Pekerjaan',
    'register.select_dept_placeholder': '— Pilih departemen —',
    'register.select_pic_placeholder': '— Pilih PIC —',
    'register.select_dept_first': '— Pilih departemen terlebih dahulu —',
    'register.loading_pic': 'Memuat PIC…',
    'register.no_active_pic': '— Tidak ada PIC aktif —',
    'register.no_pic_warning': 'Departemen ini belum memiliki PIC aktif. Hubungi petugas Security.',
    'register.success_title': 'Pendaftaran Berhasil',
    'register.success_subtitle': 'Tunjukkan barcode berikut kepada petugas Security di pos gerbang.',
    'register.visit_number_label': 'No. Kunjungan',
    'register.success_note': 'Simpan barcode ini dan tunjukan kepada petugas security untuk validasi akses masuk anda, Barcode untuk keluar akan dikirimkan setelah validasi check-in oleh petugas security, periksa whatsapp/email anda.',
    'register.btn_open_pass': 'Buka Halaman Pass',
    'camera.modal_title': 'Arahkan KTP / Identitas',
    'camera.guideline_title': 'KTP / SIM',
    'camera.guideline_pos': 'Posisi Rata',
    'camera.guideline_hint': 'Pastikan tulisan NIK terlihat jelas & tidak silau',
    'camera.btn_cancel': 'Batal',
    'camera.btn_capture': 'Ambil Foto',
    'camera.btn_file': 'Dari File',
    'camera.switch_cam': 'Ganti kamera depan / belakang',

    // Dashboard
    'dashboard.title': 'Dashboard Kunjungan',
    'dashboard.subtitle': 'Ringkasan aktivitas tamu dan operasional pabrik Semen Merah Putih — Plant Batam hari ini.',
    'dashboard.today_visitors': 'Tamu Hari Ini',
    'dashboard.overall_visitors': 'Total Tamu Keseluruhan',
    'dashboard.inside_plant': 'Di Dalam Pabrik',
    'dashboard.completed_today': 'Selesai Hari Ini',
    'dashboard.waiting_validation': 'Menunggu Validasi',
    'dashboard.recent_activity': 'Aktivitas Kunjungan Terkini',
    'dashboard.btn_quick_register': 'Daftarkan Tamu Pre-Reg',
    'dashboard.btn_scan': 'Buka Scanner Barcode',

    // Visits Page
    'visits.title': 'Data Kunjungan Tamu',
    'visits.subtitle': 'Daftar seluruh tamu pabrik baik walk-in maupun janji temu.',
    'visits.btn_preregister': 'Buat Janji Temu (Pre-Reg)',
    'visits.search_placeholder': 'Cari nama, tanggal, no. badge, no. kunjungan...',
    'visits.filter_all_status': 'Semua Status',
    'visits.filter_reset': 'Reset Filter',
    'visits.col_number': 'No. Kunjungan',
    'visits.col_visitor': 'Tamu',
    'visits.col_dept': 'Departemen',
    'visits.col_pic': 'PIC',
    'visits.col_type': 'Tipe',
    'visits.col_status': 'Status',
    'visits.col_date': 'Tanggal',
    'visits.col_in': 'Masuk',
    'visits.col_out': 'Keluar',
    'visits.col_action': 'Aksi',
    'visits.btn_validate': 'Validasi',
    'visits.btn_checkin': 'Check-In',
    'visits.btn_checkout': 'Check-Out',
    'visits.btn_cancel': 'Batalkan',
    'visits.btn_export': 'Unduh Excel (.xlsx)',
    'visits.empty': 'Belum ada data kunjungan yang cocok.',

    // Master Page
    'master.title': 'Master Data',
    'master.subtitle': 'Kelola departemen dan akun pengguna sistem.',
    'master.tab_departments': 'Departemen',
    'master.tab_users': 'Pengguna & PIC',
    'master.btn_add_dept': 'Tambah Departemen',
    'master.btn_add_user': 'Tambah Pengguna',
    'master.col_name': 'Nama',
    'master.col_username': 'Username',
    'master.col_email': 'Email',
    'master.col_role': 'Role',
    'master.col_dept': 'Departemen',
    'master.col_phone': 'WhatsApp',
    'master.col_status': 'Status',
    'master.active': 'Aktif',
    'master.inactive': 'Nonaktif',
    'master.username_hint': 'Digunakan untuk login selain email.',

    // Reports Page
    'reports.title': 'Laporan Kunjungan',
    'reports.subtitle': 'Rekapitulasi data tamu berdasarkan periode dan status.',
    'reports.from_date': 'Dari tanggal',
    'reports.to_date': 'Sampai tanggal',
    'reports.status': 'Status',
    'reports.btn_apply': 'Terapkan Filter',
    'reports.btn_download_excel': 'Unduh Laporan Excel (.xlsx)',
    'reports.stat_total': 'Total Kunjungan',
    'reports.stat_onsite': 'Masih di Dalam',
    'reports.stat_duration': 'Rata-rata Durasi',
    'reports.details': 'Rincian Data',
    'reports.empty': 'Tidak ada data pada periode ini.',

    // Scan Page
    'scan.title': 'Scan Barcode Kunjungan',
    'scan.subtitle': 'Arahkan kamera ke QR Code tamu untuk Check-in atau Check-out.',
    'scan.btn_start': 'Nyalakan Kamera',
    'scan.btn_stop': 'Matikan Kamera',
    'scan.manual_search': 'Cari Manual Nomor Kunjungan',

    // WhatsApp Page
    'wa.title': 'WhatsApp Gateway',
    'wa.subtitle': 'Monitoring koneksi Baileys dan log notifikasi sistem.',
    'wa.status_connected': 'Terhubung',
    'wa.status_disconnected': 'Terputus',
    'wa.status_connecting': 'Menghubungkan…',
    'wa.status_qr': 'Menunggu Scan QR',
    'wa.btn_reload': 'Muat Ulang',
    'wa.btn_reconnect': 'Muat Ulang QR',
    'wa.btn_restart': 'Restart Gateway',
    'wa.btn_reset': 'Reset & Koneksi Ulang',
    'wa.btn_logout': 'Putuskan Sesi',
    'wa.reset_hint': 'Jika koneksi gagal berulang kali, gunakan Reset & Koneksi Ulang untuk menghapus sesi lama dan memindai QR baru.',
    'wa.reset_confirm_title': 'Reset & Koneksi Ulang WhatsApp',
    'wa.reset_confirm_msg': 'Hapus seluruh data sesi WhatsApp yang tersimpan dan mulai koneksi baru? Anda perlu scan ulang kode QR dengan HP gateway.',
    'wa.reset_confirm_btn': 'Ya, Reset & Koneksi Ulang',
    'wa.test_send': 'Kirim Pesan Uji Coba',
    'wa.logs_title': 'Riwayat Pengiriman Notifikasi',
    'wa.recipients_title': 'Penerima Notifikasi Manajemen'
  },
  en: {
    // Navigation & Shell
    'nav.dashboard': 'Dashboard',
    'nav.scan': 'Scan Barcode',
    'nav.visits': 'Visitor Records',
    'nav.visits_short': 'Visits',
    'nav.she': 'SHE Induction Data',
    'nav.induction_letter': 'Generate HSE Induction Cover Letter',
    'nav.reports': 'Reports',
    'nav.master': 'Master Data',
    'nav.whatsapp': 'WhatsApp Gateway',
    'nav.features': 'Feature Management',
    'nav.profile': 'My Profile',
    'nav.profile_short': 'Profile',
    'nav.logout': 'Sign Out',
    'nav.logout_btn': 'Sign Out',
    'nav.register_guest': 'Guest Registration (Walk-in)',
    'nav.mode_light': 'Light Mode',
    'nav.mode_dark': 'Dark Mode',

    // App Branding
    'app.title': 'Semen Merah Putih',
    'app.subtitle': 'Visitor Management · Batam',
    'app.welcome': 'Welcome',
    'app.install': 'Install App',
    'app.install_prompt': 'Install VMS app on your device for fast, native-like access.',

    // Common Actions
    'action.save': 'Save',
    'action.cancel': 'Cancel',
    'action.delete': 'Delete',
    'action.edit': 'Edit',
    'action.add': 'Add',
    'action.search': 'Search...',
    'action.filter': 'Filter',
    'action.export': 'Download Excel Report (.xlsx)',
    'action.close': 'Close',
    'action.back': 'Back',
    'action.refresh': 'Refresh',
    'action.confirm': 'Confirm',
    'action.apply': 'Apply',
    'action.reset': 'Reset',
    'action.change_photo': 'Change Photo',
    'action.retake_photo': 'Retake Photo',
    'action.open_camera': 'Open Camera Directly',
    'action.choose_file': 'Choose from File / Gallery',

    // Modul Data Induction SHE
    'she.title': 'SHE Induction Data',
    'she.subtitle': 'Safety Induction K3 verification and monitoring dashboard for factory field visitors',
    'she.total_work': 'Total Field Visitors',
    'she.inducted': 'Induction Completed',
    'she.pending_induction': 'Needs Safety Induction',
    'she.active_in_plant': 'Currently Inside Plant',
    'she.today_work': "Today's Field Visitors",
    'she.waiting_entry': 'Waiting Check-In',
    'she.office_today': 'Office Visitors Today',
    'she.headcount_active': 'Active headcount inside plant',
    'she.waiting_desc': 'Scheduled / not checked in',
    'she.office_desc': 'Without physical work (no induction)',
    'she.tab_active': 'Inside Plant',
    'she.tab_pending': 'Needs Induction',
    'she.tab_inducted': 'Inducted',
    'she.tab_today': 'Today',
    'she.tab_waiting': 'Waiting Entry',
    'she.tab_all': 'All History',
    'she.col_visit_no': 'Visit No.',
    'she.col_guest_team': 'Visitor & Team Names',
    'she.col_company': 'Company',
    'she.col_pic_dept': 'PIC & Department',
    'she.col_work_desc': 'Field Work Description',
    'she.col_status': 'Visitor Status',
    'she.col_induction': 'HSE Induction',
    'she.col_action': 'Action',
    'she.btn_settings': 'SHE WA Settings',
    'she.btn_mark_inducted': 'Mark as Inducted',
    'she.btn_mark_pending': 'Revert to Not Inducted',
    'she.btn_inducted_done': 'Inducted',
    'she.btn_finish_induction': 'Finish Induction',
    'she.badge_inducted': 'Induction Completed',
    'she.badge_needs_induction': 'Needs SHE Induction',
    'she.btn_detail_copy': 'Details & Copy',
    'she.btn_send_wa': 'Send WA',
    'she.btn_detail': 'Details',

    // Common Words
    'common.visitors': 'Visitors',
    'common.sessions': 'arrival sessions',
    'common.sessions_done': 'verified sessions',
    'common.sessions_pending': 'uninducted sessions',
    'common.people': 'people',
    'common.status': 'Status',
    'common.in': 'Entry',
    'common.out': 'Exit',
    'common.today': 'Today',

    // Pass & Scan Security
    'pass.checkin_btn': 'CONFIRM CHECK-IN (GUEST ENTRY)',
    'pass.checkout_btn': 'CONFIRM CHECK-OUT (GUEST EXIT)',
    'pass.area_office': 'Office Area',
    'pass.area_plant': 'Plant / Field Area',
    'pass.k3_notice_title': 'Requires SHE Safety Induction',
    'pass.k3_notice_desc': 'Guest has scheduled work in the plant operational area. Please undergo Safety Induction with HSE / SHE Team before starting work.',
    'pass.k3_inducted_title': 'Safety Induction Completed',
    'pass.k3_inducted_desc': 'Guest has been verified and completed Safety Induction with SHE Team.',

    // Auth & Login
    'login.title': 'Sign in to system',
    'login.subtitle': 'Use your registered internal account.',
    'login.identifier_label': 'Email / Username / Phone',
    'login.identifier_placeholder': 'name@cemindo.com, username, or 0812xxxx',
    'login.password_label': 'Password',
    'login.password_placeholder': '••••••••',
    'login.btn_submit': 'Sign In to System',
    'login.submitting': 'Signing in...',
    'login.forgot_password': 'Forgot your account password?',
    'login.guest_prompt': 'Walk-in visitor? Register your arrival here →',
    'login.tab_all': 'Smart (All)',
    'login.tab_email': 'Email',
    'login.tab_username': 'Username',
    'login.tab_phone': 'WhatsApp Phone',

    // Forgot Password
    'forgot.title': 'Reset Password',
    'forgot.desc': 'Enter your registered Email, Username, or WhatsApp number. A 6-digit OTP verification code will be sent to your WhatsApp.',
    'forgot.btn_send_otp': 'Send OTP Code to WhatsApp',
    'forgot.otp_label': '6-Digit OTP Code',
    'forgot.otp_placeholder': '123456',
    'forgot.new_password_label': 'New Password (Min. 6 Chars)',
    'forgot.confirm_password_label': 'Confirm New Password',
    'forgot.btn_verify_reset': 'Verify OTP & Set New Password',
    'forgot.back_to_login': 'Back to Sign In',

    // Profile Page
    'profile.title': 'User Profile',
    'profile.subtitle': 'Manage your personal account details and independently update your password.',
    'profile.info_card': 'Personal Information',
    'profile.name': 'Full Name',
    'profile.username': 'Username',
    'profile.email': 'Email Address',
    'profile.phone': 'WhatsApp Number',
    'profile.role': 'System Role',
    'profile.department': 'Department',
    'profile.security_card': 'Change Password',
    'profile.current_password': 'Current Password',
    'profile.new_password': 'New Password',
    'profile.confirm_password': 'Confirm New Password',
    'profile.btn_update_info': 'Save Profile Changes',
    'profile.btn_change_password': 'Update Password',
    'profile.active_features': 'Your Active System Privileges',

    // Statuses
    'status.WAITING_VALIDATION': 'Waiting Validation',
    'status.APPROVED': 'Scheduled',
    'status.CHECKED_IN': 'Inside Plant',
    'status.CHECKED_OUT': 'Completed',
    'status.REJECTED': 'Rejected',
    'status.CANCELLED': 'Cancelled',
    'type.WALK_IN': 'Walk-In',
    'type.PRE_REGISTERED': 'Pre-Registered',

    // Form Registration
    'register.title': 'Visitor Registration Form',
    'register.subtitle': 'Fill in the form before entering plant premises. Security personnel will validate your visit.',
    'register.badge': 'Visitor Registration',
    'register.section_guest': 'Guest Details',
    'register.section_purpose': 'Visit Purpose',
    'register.section_other': 'Additional Details',
    'register.full_name': 'Full Name (as in ID) *',
    'register.phone': 'WhatsApp Number *',
    'register.phone_hint': 'Pass barcode & notifications will be sent to this number.',
    'register.email': 'Guest Email (Optional)',
    'register.email_hint': 'If provided, the QR Code pass & visit notifications will also be sent to this email.',
    'register.btn_register_another': 'Register Another Visitor',
    'register.identity_photo': 'Identity Photo (KTP / Driver License / Passport) *',
    'register.identity_photo_desc': 'Clear original ID photo is required.',
    'register.identity_number': 'Identity Number (KTP / SIM / Passport) *',
    'register.identity_number_hint': '',
    'register.company': 'Company / Institution *',
    'register.company_placeholder': '',
    'register.identity_placeholder': '',
    'register.department': 'Target Department *',
    'register.pic': 'Host PIC / Visited Person *',
    'register.purpose': 'Visit Purpose *',
    'register.purpose_placeholder': '',
    'register.visitors_count': 'Number of Visitors',
    'register.vehicle_plate': 'Vehicle License Plate',
    'register.btn_submit': 'Submit & Get Visitor Barcode',
    'register.submitting': 'Submitting form…',
    'register.required_tag': 'Required',
    'register.can_edit': 'Editable',
    'register.photo_btn_camera': 'Open Camera Directly',
    'register.photo_btn_file': 'Choose from File / Gallery',
    'register.photo_hint': 'Clear and non-blurry original ID photo.',
    'register.retake_photo': 'Retake Photo',
    'register.change_file': 'Change File',
    'register.delete_photo': 'Delete',
    'register.photo_saved': 'Photo saved successfully. Please enter your identity number in the field below.',
    'register.photo_blur_warn': 'Photo looks slightly blurry — please consider retaking so your ID is clearly legible.',
    'register.induction_required_title': 'Mandatory K3 Safety Induction (SHE Team)',
    'register.induction_required_desc': 'Because you will be performing field/plant work, you MUST complete K3 Safety Induction by the SHE Team first. Until inducted by the SHE Team, you are PROHIBITED from starting work.',
    'register.work_plan_label': 'Work Description',
    'register.select_dept_placeholder': '— Select department —',
    'register.select_pic_placeholder': '— Select PIC —',
    'register.select_dept_first': '— Select department first —',
    'register.loading_pic': 'Loading PICs…',
    'register.no_active_pic': '— No active PIC —',
    'register.no_pic_warning': 'This department has no active PIC. Please contact Security.',
    'register.success_title': 'Registration Successful',
    'register.success_subtitle': 'Show the following barcode to the Security officer at the gate.',
    'register.visit_number_label': 'Visit Number',
    'register.success_note': 'Save this barcode and show it to the Security officer for entry validation. Your check-out barcode will be sent after check-in validation by the Security officer; please check your WhatsApp/email.',
    'register.btn_open_pass': 'Open Visitor Pass',
    'camera.modal_title': 'Align ID Card / Passport',
    'camera.guideline_title': 'ID / Driver License',
    'camera.guideline_pos': 'Keep Level',
    'camera.guideline_hint': 'Ensure ID number is clear & glare-free',
    'camera.btn_cancel': 'Cancel',
    'camera.btn_capture': 'Take Photo',
    'camera.btn_file': 'From File',
    'camera.switch_cam': 'Switch front / rear camera',

    // Dashboard
    'dashboard.title': 'Visits Dashboard',
    'dashboard.subtitle': 'Today’s visitor summary and Semen Merah Putih — Plant Batam operational activity.',
    'dashboard.today_visitors': "Today's Visitors",
    'dashboard.overall_visitors': 'Total Overall Visitors',
    'dashboard.inside_plant': 'Inside Plant',
    'dashboard.completed_today': 'Completed Today',
    'dashboard.waiting_validation': 'Pending Validation',
    'dashboard.recent_activity': 'Recent Visit Activities',
    'dashboard.btn_quick_register': 'Pre-Register Guest',
    'dashboard.btn_scan': 'Open QR Scanner',
    'dashboard.trend_7d': 'Visits in Last 7 Days',
    'dashboard.by_department': 'Visitors by Department',
    'dashboard.empty_dept': 'No visitors today yet.',

    // Visits Page
    'visits.title': 'Visitor Records',
    'visits.subtitle': 'All factory guests both walk-in and pre-registered.',
    'visits.btn_preregister': 'New Appointment (Pre-Reg)',
    'visits.search_placeholder': 'Search name, date, badge no, visit no...',
    'visits.filter_all_status': 'All Statuses',
    'visits.filter_reset': 'Reset Filters',
    'visits.col_number': 'Visit No.',
    'visits.col_visitor': 'Visitor',
    'visits.col_dept': 'Department',
    'visits.col_pic': 'Host PIC',
    'visits.col_type': 'Type',
    'visits.col_status': 'Status',
    'visits.col_date': 'Date',
    'visits.col_in': 'Check-In',
    'visits.col_out': 'Check-Out',
    'visits.col_action': 'Action',
    'visits.btn_validate': 'Validate',
    'visits.btn_checkin': 'Check-In',
    'visits.btn_checkout': 'Check-Out',
    'visits.btn_cancel': 'Cancel',
    'visits.btn_export': 'Download Excel (.xlsx)',
    'visits.empty': 'No matching visits found.',

    // Master Page
    'master.title': 'Master Data',
    'master.subtitle': 'Manage departments and system user accounts.',
    'master.tab_departments': 'Departments',
    'master.tab_users': 'Users & PIC',
    'master.btn_add_dept': 'Add Department',
    'master.btn_add_user': 'Add User',
    'master.col_name': 'Name',
    'master.col_username': 'Username',
    'master.col_email': 'Email',
    'master.col_role': 'Role',
    'master.col_dept': 'Department',
    'master.col_phone': 'WhatsApp',
    'master.col_status': 'Status',
    'master.active': 'Active',
    'master.inactive': 'Inactive',
    'master.username_hint': 'Used for login as alternative to email.',

    // Reports Page
    'reports.title': 'Visit Reports',
    'reports.subtitle': 'Visitor recap based on date period and status.',
    'reports.from_date': 'From Date',
    'reports.to_date': 'To Date',
    'reports.status': 'Status',
    'reports.btn_apply': 'Apply Filter',
    'reports.btn_download_excel': 'Download Excel Report (.xlsx)',
    'reports.stat_total': 'Total Visits',
    'reports.stat_onsite': 'Still Inside',
    'reports.stat_duration': 'Average Duration',
    'reports.details': 'Data Details',
    'reports.empty': 'No data found in this period.',

    // Scan Page
    'scan.title': 'Scan Visitor Pass',
    'scan.subtitle': 'Point camera to guest QR code for Check-in or Check-out.',
    'scan.btn_start': 'Start Camera',
    'scan.btn_stop': 'Stop Camera',
    'scan.manual_search': 'Manual Visit Number Search',

    // WhatsApp Page
    'wa.title': 'Notification Gateway (WhatsApp & Email)',
    'wa.subtitle': 'WhatsApp & Email SMTP connections for visit barcodes and automatic notifications.',
    'wa.status_connected': 'Connected',
    'wa.status_disconnected': 'Disconnected',
    'wa.status_connecting': 'Connecting…',
    'wa.status_qr': 'Waiting for QR Scan',
    'wa.btn_reload': 'Reload',
    'wa.btn_reconnect': 'Reload QR',
    'wa.btn_restart': 'Restart Gateway',
    'wa.btn_reset': 'Reset & Reconnect',
    'wa.btn_logout': 'Disconnect Session',
    'wa.reset_hint': 'If connection keeps failing, use Reset & Reconnect to clear the old session and scan a new QR code.',
    'wa.reset_confirm_title': 'Reset & Reconnect WhatsApp',
    'wa.reset_confirm_msg': 'Clear all saved WhatsApp session credentials and start a new connection? You will need to scan a new QR code with the gateway phone.',
    'wa.reset_confirm_btn': 'Yes, Reset & Reconnect',
    'wa.test_send': 'Send Test Message',
    'wa.logs_title': 'Notification Delivery Logs',
    'wa.recipients_title': 'Management Notification Recipients'
  }
};

const I18nContext = createContext({
  lang: 'id',
  setLang: () => { },
  toggleLang: () => { },
  t: (key, fallback) => fallback || key
});

export function I18nProvider({ children }) {
  const [lang, setLang] = useState(() => {
    try {
      return localStorage.getItem('vms_lang') || 'id';
    } catch {
      return 'id';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('vms_lang', lang);
    } catch { }
    document.documentElement.lang = lang;

    let rafId = null;
    let isApplying = false;

    const run = () => {
      if (isApplying) return;
      isApplying = true;
      try {
        applyDomTranslation(document.body, lang);
      } finally {
        isApplying = false;
      }
    };

    run();
    const timer = setTimeout(run, 120);

    const observer = new MutationObserver(() => {
      if (isApplying) return;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(run);
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });

    return () => {
      clearTimeout(timer);
      if (rafId) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [lang]);

  const toggleLang = () => {
    setLang((prev) => (prev === 'id' ? 'en' : 'id'));
  };

  /**
   * Translates a key or fallback phrase cleanly without broken word-by-word substitution.
   */
  const t = (key, fallback) => {
    if (!key) return '';

    // 1. Cek langsung di kamus eksplisit berdasarkan key
    const currentDict = DICTIONARY[lang] || DICTIONARY.id;
    if (currentDict && currentDict[key]) {
      return currentDict[key];
    }

    const textToTranslate = String(fallback || key);

    // Jika bahasa Indonesia (bahasa asal), kembalikan teks aslinya
    if (lang === 'id') {
      return textToTranslate;
    }

    const normalized = textToTranslate.trim().toLowerCase();

    // 2. Cek kamus frasa & pola terpadu
    if (EXACT_ID_TO_EN[normalized]) {
      return EXACT_ID_TO_EN[normalized];
    }

    const patternTranslated = translatePhraseIdToEn(textToTranslate);
    if (patternTranslated !== textToTranslate) {
      return patternTranslated;
    }

    // 3. Cek apakah fallback string itu sendiri terdaftar sebagai value di kamus bahasa Indonesia
    for (const [k, val] of Object.entries(DICTIONARY.id)) {
      if (val.toLowerCase() === normalized) {
        if (DICTIONARY.en[k]) return DICTIONARY.en[k];
      }
    }

    return textToTranslate;
  };

  return (
    <I18nContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
