import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  EXACT_ID_TO_EN,
  EXACT_ID_TO_ZH,
  translatePhraseIdToEn,
  translatePhraseIdToZh,
  translatePhrase
} from './translations.js';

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

    if (lang !== 'id') {
      const current = node.nodeValue || '';
      if (!current.trim()) continue;
      // Simpan teks asli ID sebelum diterjemahkan (atau perbarui jika React mengganti konten)
      let orig = originalTextMap.get(node);
      if (orig === undefined) {
        const next = translatePhrase(current, lang);
        if (next !== current) {
          originalTextMap.set(node, current);
          node.nodeValue = next;
        }
      } else {
        const expected = translatePhrase(orig, lang);
        if (current !== expected) {
          // Cek apakah teks saat ini merupakan terjemahan bahasa lain dari orig (user baru ganti bahasa)
          const isPrevLangTranslation =
            current === translatePhraseIdToEn(orig) ||
            current === translatePhraseIdToZh(orig) ||
            current === orig;
          if (isPrevLangTranslation) {
            node.nodeValue = expected;
          } else {
            // React baru saja memperbarui node ini dengan teks baru
            const next = translatePhrase(current, lang);
            if (next !== current) {
              originalTextMap.set(node, current);
              node.nodeValue = next;
            } else {
              originalTextMap.delete(node);
            }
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
      if (lang !== 'id') {
        if (!saved) saved = {};
        if (saved[attr] === undefined) {
          const next = translatePhrase(val, lang);
          if (next !== val) {
            saved[attr] = val;
            originalAttrMap.set(el, saved);
            el.setAttribute(attr, next);
          }
        } else {
          const expected = translatePhrase(saved[attr], lang);
          if (val !== expected) {
            const isPrevLangTranslation =
              val === translatePhraseIdToEn(saved[attr]) ||
              val === translatePhraseIdToZh(saved[attr]) ||
              val === saved[attr];
            if (isPrevLangTranslation) {
              el.setAttribute(attr, expected);
            } else {
              const next = translatePhrase(val, lang);
              if (next !== val) {
                saved[attr] = val;
                el.setAttribute(attr, next);
              } else {
                delete saved[attr];
              }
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
    'login.title': 'Masuk',
    'login.subtitle': 'Gunakan akun internal yang telah terdaftar.',
    'login.identifier_label': 'Email / Username / No. HP',
    'login.identifier_placeholder': 'nama@cemindo.com, username, atau 0812xxxx',
    'login.password_label': 'Kata Sandi',
    'login.password_placeholder': '••••••••',
    'login.btn_submit': 'Masuk',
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
    'status.WAITING_INDUCTION': 'Menunggu Induction',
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
    'register.badge_already_inducted': 'Sudah di Induction',
    'register.badge_office_barcode_she': 'Induction via Barcode SHE',
    'register.induction_already_title': 'Tamu Sudah di Induction',
    'register.induction_already_form_desc': 'Data tamu (Nama, WhatsApp, NIK, Keperluan Kunjungan, dan Rincian Pekerjaan) sesuai dengan riwayat Safety Induction sebelumnya.',
    'register.induction_no_notif_desc': 'Tim SHE tidak akan menerima notifikasi butuh induction lagi.',
    'register.induction_already_pass_desc': 'Safety Induction K3 Anda masih aktif dan berlaku. Tim SHE tidak perlu mendapatkan notifikasi induction ulang.',
    'register.valid_until': 'berlaku s/d',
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
    'wa.recipients_title': 'Penerima Notifikasi Manajemen',
    'wa.tab_gateway': 'Gateway & Log',
    'wa.tab_blast': 'Blasting WA & Email',
    'wa.blast_channel_title': '1. Pilih Kanal Pengiriman',
    'wa.blast_channel_hint': 'Bisa pilih keduanya atau salah satu',
    'wa.blast_password_title': '2. Pengaturan Password pada Pesan',
    'wa.blast_users_title': '3. Pilih PIC / User Terdaftar (Master Data)',
    'wa.blast_editor_title': '4. Isi Pesan Blasting (Custom / Generate)',
    'wa.blast_btn_generate': 'Generate Info Sistem & Akun',
    'wa.blast_btn_send': 'Kirim Blasting Sekarang',
    'wa.blast_confirm_title': 'Konfirmasi Pengiriman Blasting',
    'wa.blast_confirm_btn': 'Ya, Kirim Blasting',
    'wa.blast_err_channel_title': 'Kanal Belum Dipilih',
    'wa.blast_err_channel_msg': 'Centang minimal satu kanal pengiriman: WhatsApp atau Email.',
    'wa.blast_err_user_title': 'Penerima Belum Dipilih',
    'wa.blast_err_user_msg': 'Pilih minimal satu PIC / User dari daftar Master Data.',
    'wa.blast_err_wa_title': 'Pesan WhatsApp Kosong',
    'wa.blast_err_wa_msg': 'Isi pesan WhatsApp terlebih dahulu atau klik Generate.',
    'wa.blast_err_email_title': 'Isi Email Belum Lengkap',
    'wa.blast_err_email_msg': 'Subjek dan isi pesan Email wajib diisi atau klik Generate.',

    // Standee QR Walk-In
    'standee.modal_title': 'Pratinjau Standee QR Walk-In',
    'standee.modal_subtitle': 'Desain siap cetak ukuran A4 / A5 untuk meja Pos Security',
    'standee.generating_qr': 'Membuat barcode resolusi tinggi…',
    'standee.copy_link': 'Salin tautan',
    'standee.copied': 'Tersalin!',
    'standee.copy': 'Salin',
    'standee.guide_title': 'Petunjuk Standee Pos Security:',
    'standee.guide_desc': 'Klik "Cetak Standee" (disarankan aktifkan Background Graphics pada dialog print browser) lalu letakkan pada acrylic standee di meja Pos Security.',
    'standee.btn_print': 'Cetak Standee',
    'standee.btn_download_standee': 'Unduh Standee',
    'standee.btn_download': 'Unduh QR',
    'standee.btn_open_form': 'Buka Formulir'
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
    'login.title': 'Sign In',
    'login.subtitle': 'Use your registered internal account.',
    'login.identifier_label': 'Email / Username / Phone',
    'login.identifier_placeholder': 'name@cemindo.com, username, or 0812xxxx',
    'login.password_label': 'Password',
    'login.password_placeholder': '••••••••',
    'login.btn_submit': 'Sign In',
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
    'status.WAITING_INDUCTION': 'Waiting Induction',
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
    'register.badge_already_inducted': 'Already Inducted',
    'register.badge_office_barcode_she': 'Induction via SHE Barcode',
    'register.induction_already_title': 'Guest Already Inducted',
    'register.induction_already_form_desc': 'Guest details (Name, WhatsApp, ID Number, Visit Purpose, and Work Description) match a previous Safety Induction record.',
    'register.induction_no_notif_desc': 'The SHE team will not receive another induction notification.',
    'register.induction_already_pass_desc': 'Your K3 Safety Induction is still active and valid. The SHE team will not receive another induction notification.',
    'register.valid_until': 'valid until',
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
    'wa.recipients_title': 'Management Notification Recipients',
    'wa.tab_gateway': 'Gateway & Logs',
    'wa.tab_blast': 'WA & Email Blast',
    'wa.blast_channel_title': '1. Select Delivery Channels',
    'wa.blast_channel_hint': 'Select both or either channel',
    'wa.blast_password_title': '2. Password Settings in Message',
    'wa.blast_users_title': '3. Select Registered PIC / Users (Master Data)',
    'wa.blast_editor_title': '4. Blast Message Content (Custom / Generate)',
    'wa.blast_btn_generate': 'Generate System & Account Info',
    'wa.blast_btn_send': 'Send Blast Now',
    'wa.blast_confirm_title': 'Confirm Blast Delivery',
    'wa.blast_confirm_btn': 'Yes, Send Blast',
    'wa.blast_err_channel_title': 'No Channel Selected',
    'wa.blast_err_channel_msg': 'Check at least one delivery channel: WhatsApp or Email.',
    'wa.blast_err_user_title': 'No Recipients Selected',
    'wa.blast_err_user_msg': 'Select at least one PIC / User from Master Data.',
    'wa.blast_err_wa_title': 'WhatsApp Message Empty',
    'wa.blast_err_wa_msg': 'Please enter a WhatsApp message or click Generate.',
    'wa.blast_err_email_title': 'Incomplete Email Content',
    'wa.blast_err_email_msg': 'Email subject and body are required, or click Generate.',

    // Standee QR Walk-In
    'standee.modal_title': 'Walk-In QR Standee Preview',
    'standee.modal_subtitle': 'Print-ready A4 / A5 design for Security Gate counter',
    'standee.generating_qr': 'Generating high-resolution barcode…',
    'standee.copy_link': 'Copy link',
    'standee.copied': 'Copied!',
    'standee.copy': 'Copy',
    'standee.guide_title': 'Security Gate Standee Instructions:',
    'standee.guide_desc': 'Click "Print Standee" (recommended to enable Background Graphics in your browser print dialog) and place it in an acrylic standee on the Security Gate counter.',
    'standee.btn_print': 'Print Standee',
    'standee.btn_download_standee': 'Download Standee',
    'standee.btn_download': 'Download QR',
    'standee.btn_open_form': 'Open Form'
  },
  zh: {
    // Navigation & Shell
    'nav.dashboard': '仪表盘',
    'nav.scan': '扫描二维码',
    'nav.visits': '访客记录',
    'nav.she_induction': 'SHE 安全培训数据',
    'nav.she_induction_letter': '生成 HSE 培训介绍信',
    'nav.reports': '报表',
    'nav.master': '基础数据',
    'nav.whatsapp': 'WhatsApp 网关',
    'nav.features': '功能权限管理',
    'nav.profile': '我的资料',
    'nav.profile_short': '资料',
    'nav.logout': '退出登录',
    'nav.logout_btn': '退出登录',
    'nav.register_guest': '访客登记（现场）',
    'nav.mode_light': '浅色模式',
    'nav.mode_dark': '深色模式',

    // App Branding
    'app.title': 'Semen Merah Putih',
    'app.subtitle': '访客管理系统 · 巴淡厂区',
    'app.welcome': '欢迎',
    'app.install': '安装应用',
    'app.install_prompt': '在您的设备上安装 VMS 应用，享受快捷原生体验。',

    // Common Actions
    'action.save': '保存',
    'action.cancel': '取消',
    'action.delete': '删除',
    'action.edit': '编辑',
    'action.add': '添加',
    'action.search': '搜索...',
    'action.filter': '筛选',
    'action.export': '下载 Excel 报表 (.xlsx)',
    'action.close': '关闭',
    'action.back': '返回',
    'action.refresh': '刷新',
    'action.confirm': '确认',
    'action.apply': '应用',
    'action.reset': '重置',
    'action.change_photo': '更换照片',
    'action.retake_photo': '重新拍照',
    'action.open_camera': '直接打开相机',
    'action.choose_file': '从文件 / 相册选择',

    // Modul Data Induction SHE
    'she.title': 'SHE 安全培训数据',
    'she.subtitle': '厂区现场作业访客 K3 安全培训核验与监控仪表盘',
    'she.total_work': '现场作业访客总数',
    'she.inducted': '已完成培训',
    'she.pending_induction': '需进行安全培训',
    'she.active_in_plant': '当前在厂区内',
    'she.today_work': '今日现场作业访客',
    'she.waiting_entry': '等待入厂',
    'she.office_today': '今日办公区访客',
    'she.headcount_active': '厂区内当前在场人数',
    'she.waiting_desc': '已预约 / 尚未入厂',
    'she.office_desc': '无现场作业（无需培训）',
    'she.tab_active': '在厂区内',
    'she.tab_pending': '待培训',
    'she.tab_inducted': '已培训',
    'she.tab_today': '今日',
    'she.tab_waiting': '等待入厂',
    'she.tab_all': '全部记录',
    'she.col_visit_no': '访问编号',
    'she.col_guest_team': '访客及随行人员姓名',
    'she.col_company': '公司',
    'she.col_pic_dept': '对接人 (PIC) 与部门',
    'she.col_work_desc': '现场作业说明',
    'she.col_status': '访客状态',
    'she.col_induction': 'HSE 安全培训',
    'she.col_action': '操作',
    'she.btn_settings': 'SHE 通知设置',
    'she.btn_mark_inducted': '标记为已培训',
    'she.btn_mark_pending': '撤回为未培训',
    'she.btn_inducted_done': '已培训',
    'she.btn_finish_induction': '完成培训',
    'she.badge_inducted': '已完成培训',
    'she.badge_needs_induction': '需要 SHE 安全培训',
    'she.btn_detail_copy': '详情与复制',
    'she.btn_send_wa': '发送 WA',
    'she.btn_detail': '详情',

    // Common Words
    'common.visitors': '访客',
    'common.sessions': '次到访',
    'common.sessions_done': '次已核验',
    'common.sessions_pending': '次待培训',
    'common.people': '人',
    'common.status': '状态',
    'common.in': '入厂',
    'common.out': '出厂',
    'common.today': '今天',

    // Pass & Scan Security
    'pass.checkin_btn': '确认入厂 (访客进入)',
    'pass.checkout_btn': '确认出厂 (访客离开)',
    'pass.area_office': '办公区',
    'pass.area_plant': '厂区 / 现场作业区',
    'pass.k3_notice_title': '需要 SHE 安全培训',
    'pass.k3_notice_desc': '访客计划在厂区作业区域工作。开始作业前请先与 HSE / SHE 团队完成安全培训。',
    'pass.k3_inducted_title': '已完成安全培训',
    'pass.k3_inducted_desc': '访客已通过 SHE 团队核验并完成安全培训。',

    // Auth & Login
    'login.title': '登录',
    'login.subtitle': '请使用已注册的内部账号。',
    'login.identifier_label': '邮箱 / 用户名 / 手机号',
    'login.identifier_placeholder': 'name@cemindo.com、用户名或 0812xxxx',
    'login.password_label': '密码',
    'login.password_placeholder': '••••••••',
    'login.btn_submit': '登录',
    'login.submitting': '正在登录...',
    'login.forgot_password': '忘记您的账号密码？',
    'login.guest_prompt': '现场来访？点击此处登记 →',
    'login.tab_all': '智能识别 (全部)',
    'login.tab_email': '邮箱',
    'login.tab_username': '用户名',
    'login.tab_phone': 'WhatsApp 手机',

    // Forgot Password
    'forgot.title': '重置密码',
    'forgot.desc': '请输入您注册的邮箱、用户名或 WhatsApp 号码。系统将向您的 WhatsApp 发送 6 位 OTP 验证码。',
    'forgot.btn_send_otp': '发送 OTP 验证码至 WhatsApp',
    'forgot.otp_label': '6 位 OTP 验证码',
    'forgot.otp_placeholder': '123456',
    'forgot.new_password_label': '新密码（至少 6 位）',
    'forgot.confirm_password_label': '确认新密码',
    'forgot.btn_verify_reset': '验证 OTP 并设置新密码',
    'forgot.back_to_login': '返回登录',

    // Profile Page
    'profile.title': '个人资料',
    'profile.subtitle': '管理您的个人账户信息并自主修改密码。',
    'profile.info_card': '个人信息',
    'profile.name': '全名',
    'profile.username': '用户名',
    'profile.email': '邮箱地址',
    'profile.phone': 'WhatsApp 号码',
    'profile.role': '系统角色',
    'profile.department': '部门',
    'profile.security_card': '修改密码',
    'profile.current_password': '当前密码',
    'profile.new_password': '新密码',
    'profile.confirm_password': '确认新密码',
    'profile.btn_update_info': '保存资料更改',
    'profile.btn_change_password': '更新密码',
    'profile.active_features': '您当前生效的系统权限',

    // Statuses
    'status.WAITING_VALIDATION': '等待核验',
    'status.WAITING_INDUCTION': '等待安全培训',
    'status.APPROVED': '已预约',
    'status.CHECKED_IN': '在厂区内',
    'status.CHECKED_OUT': '已完成',
    'status.REJECTED': '已拒绝',
    'status.CANCELLED': '已取消',
    'type.WALK_IN': '现场来访',
    'type.PRE_REGISTERED': '预约来访',

    // Form Registration
    'register.title': '访客登记表',
    'register.subtitle': '进入厂区前请填写以下信息，安保人员将核验您的到访。',
    'register.badge': '访客登记',
    'register.section_guest': '访客信息',
    'register.section_purpose': '访问目的',
    'register.section_other': '补充信息',
    'register.full_name': '全名（与证件一致）*',
    'register.phone': 'WhatsApp 号码 *',
    'register.phone_hint': '通行证二维码及通知将发送至此号码。',
    'register.email': '访客邮箱（选填）',
    'register.email_hint': '如填写，二维码通行证及访问通知也将发送至该邮箱。',
    'register.btn_register_another': '登记其他访客',
    'register.identity_photo': '证件照（身份证 / 驾照 / 护照）*',
    'register.identity_photo_desc': '需提供清晰的原件证件照片。',
    'register.identity_number': '证件号码（身份证 / 驾照 / 护照）*',
    'register.identity_number_hint': '',
    'register.company': '公司 / 单位 *',
    'register.company_placeholder': '',
    'register.identity_placeholder': '',
    'register.department': '拜访部门 *',
    'register.pic': '对接人 (PIC) / 被访人 *',
    'register.purpose': '访问事由 *',
    'register.purpose_placeholder': '',
    'register.visitors_count': '来访人数',
    'register.vehicle_plate': '车牌号',
    'register.btn_submit': '提交并获取访客二维码',
    'register.submitting': '正在提交表单…',
    'register.required_tag': '必填',
    'register.can_edit': '可修改',
    'register.photo_btn_camera': '直接打开相机',
    'register.photo_btn_file': '从文件 / 相册选择',
    'register.photo_hint': '清晰无模糊的原件证件照。',
    'register.retake_photo': '重新拍照',
    'register.change_file': '更换文件',
    'register.delete_photo': '删除',
    'register.photo_saved': '照片保存成功，请在下方输入您的证件号码。',
    'register.photo_blur_warn': '照片略显模糊，建议重拍以确保证件信息清晰可读。',
    'register.induction_required_title': '必须进行 K3 安全培训（SHE 团队）',
    'register.induction_required_desc': '因您将进入厂区/现场作业，必须先由 SHE 团队完成 K3 安全培训。在 SHE 团队完成培训前，严禁开始作业。',
    'register.badge_already_inducted': '已完成安全培训',
    'register.badge_office_barcode_she': '通过 SHE 二维码培训',
    'register.induction_already_title': '访客已完成安全培训',
    'register.induction_already_form_desc': '访客信息（姓名、WhatsApp、证件号、访问事由及作业内容）与历史安全培训记录一致。',
    'register.induction_no_notif_desc': 'SHE 团队将不再收到需要安全培训的通知。',
    'register.induction_already_pass_desc': '您的 K3 安全培训仍在有效期内。SHE 团队将不再收到重复培训通知。',
    'register.valid_until': '有效期至',
    'register.work_plan_label': '作业内容说明',
    'register.select_dept_placeholder': '— 选择部门 —',
    'register.select_pic_placeholder': '— 选择对接人 —',
    'register.select_dept_first': '— 请先选择部门 —',
    'register.loading_pic': '正在加载对接人…',
    'register.no_active_pic': '— 暂无可用对接人 —',
    'register.no_pic_warning': '该部门暂无在职对接人，请联系安保人员。',
    'register.success_title': '登记成功',
    'register.success_subtitle': '请向大门安保人员出示以下二维码。',
    'register.visit_number_label': '访问编号',
    'register.success_note': '请保存此二维码并在入厂核验时向安保人员出示。出厂二维码将在安保完成入厂核验后发送，请留意您的 WhatsApp / 邮箱。',
    'register.btn_open_pass': '打开访客通行证',
    'camera.modal_title': '请对准身份证 / 护照',
    'camera.guideline_title': '身份证 / 驾照',
    'camera.guideline_pos': '保持水平',
    'camera.guideline_hint': '确保证件号码清晰且无反光',
    'camera.btn_cancel': '取消',
    'camera.btn_capture': '拍照',
    'camera.btn_file': '选择文件',
    'camera.switch_cam': '切换前后摄像头',

    // Dashboard
    'dashboard.title': '访客仪表盘',
    'dashboard.subtitle': '今日访客概览及 Semen Merah Putih — 巴淡厂区运营动态。',
    'dashboard.today_visitors': '今日访客',
    'dashboard.overall_visitors': '累计访客总数',
    'dashboard.inside_plant': '在厂区内',
    'dashboard.completed_today': '今日已完成',
    'dashboard.waiting_validation': '等待核验',
    'dashboard.recent_activity': '近期访问动态',
    'dashboard.btn_quick_register': '访客预登记',
    'dashboard.btn_scan': '打开二维码扫描',
    'dashboard.trend_7d': '近 7 天访客趋势',
    'dashboard.by_department': '各部门访客统计',
    'dashboard.empty_dept': '今日暂无访客。',

    // Visits Page
    'visits.title': '访客记录',
    'visits.subtitle': '所有现场来访与预约访客记录。',
    'visits.btn_preregister': '新建预约 (Pre-Reg)',
    'visits.search_placeholder': '搜索姓名、日期、访客证号、访问编号...',
    'visits.filter_all_status': '全部状态',
    'visits.filter_reset': '重置筛选',
    'visits.col_number': '访问编号',
    'visits.col_visitor': '访客',
    'visits.col_dept': '部门',
    'visits.col_pic': '对接人',
    'visits.col_type': '类型',
    'visits.col_status': '状态',
    'visits.col_date': '日期',
    'visits.col_in': '入厂',
    'visits.col_out': '出厂',
    'visits.col_action': '操作',
    'visits.btn_validate': '核验',
    'visits.btn_checkin': '入厂',
    'visits.btn_checkout': '出厂',
    'visits.btn_cancel': '取消',
    'visits.btn_export': '下载 Excel (.xlsx)',
    'visits.empty': '未找到匹配的访问记录。',

    // Master Page
    'master.title': '基础数据',
    'master.subtitle': '管理部门与系统用户账号。',
    'master.tab_departments': '部门',
    'master.tab_users': '用户与对接人',
    'master.btn_add_dept': '新增部门',
    'master.btn_add_user': '新增用户',
    'master.col_name': '名称',
    'master.col_username': '用户名',
    'master.col_email': '邮箱',
    'master.col_role': '角色',
    'master.col_dept': '部门',
    'master.col_phone': 'WhatsApp',
    'master.col_status': '状态',
    'master.active': '启用',
    'master.inactive': '停用',
    'master.username_hint': '可用作邮箱之外的登录账号。',

    // Reports Page
    'reports.title': '访问报表',
    'reports.subtitle': '按日期范围和状态汇总访客数据。',
    'reports.from_date': '开始日期',
    'reports.to_date': '结束日期',
    'reports.status': '状态',
    'reports.btn_apply': '应用筛选',
    'reports.btn_download_excel': '下载 Excel 报表 (.xlsx)',
    'reports.stat_total': '总访问量',
    'reports.stat_onsite': '仍在厂内',
    'reports.stat_duration': '平均停留时长',
    'reports.details': '数据明细',
    'reports.empty': '该时间段内暂无数据。',

    // Scan Page
    'scan.title': '扫描访客通行证',
    'scan.subtitle': '将摄像头对准访客二维码以办理入厂或出厂核验。',
    'scan.btn_start': '开启摄像头',
    'scan.btn_stop': '停止摄像头',
    'scan.manual_search': '手动查询访问编号',

    // WhatsApp Page
    'wa.title': '通知网关（WhatsApp 与邮件）',
    'wa.subtitle': '用于发送访问二维码和自动通知的 WhatsApp 与邮件 SMTP 连接。',
    'wa.status_connected': '已连接',
    'wa.status_disconnected': '未连接',
    'wa.status_connecting': '正在连接…',
    'wa.status_qr': '等待扫描二维码',
    'wa.btn_reload': '重新加载',
    'wa.btn_reconnect': '刷新二维码',
    'wa.btn_restart': '重启网关',
    'wa.btn_reset': '重置并重连',
    'wa.btn_logout': '断开会话',
    'wa.reset_hint': '如果连接持续失败，请使用“重置并重连”清除旧会话并扫描新二维码。',
    'wa.reset_confirm_title': '重置并重连 WhatsApp',
    'wa.reset_confirm_msg': '确定清除所有已保存的 WhatsApp 会话凭据并重新连接吗？您需要使用网关手机扫描新的二维码。',
    'wa.reset_confirm_btn': '确认重置并重连',
    'wa.test_send': '发送测试消息',
    'wa.logs_title': '通知发送日志',
    'wa.recipients_title': '管理层通知接收人',
    'wa.tab_gateway': '网关与日志',
    'wa.tab_blast': 'WA 与邮件群发',
    'wa.blast_channel_title': '1. 选择发送渠道',
    'wa.blast_channel_hint': '可同时选择或任选其一',
    'wa.blast_password_title': '2. 消息中的密码设置',
    'wa.blast_users_title': '3. 选择已注册的 PIC / 用户（主数据）',
    'wa.blast_editor_title': '4. 群发消息内容（自定义 / 自动生成）',
    'wa.blast_btn_generate': '生成系统与账户信息',
    'wa.blast_btn_send': '立即发送群发',
    'wa.blast_confirm_title': '确认发送群发',
    'wa.blast_confirm_btn': '确认发送',
    'wa.blast_err_channel_title': '未选择发送渠道',
    'wa.blast_err_channel_msg': '请至少勾选一个发送渠道：WhatsApp 或邮件。',
    'wa.blast_err_user_title': '未选择接收人',
    'wa.blast_err_user_msg': '请从主数据列表中至少选择一个 PIC / 用户。',
    'wa.blast_err_wa_title': 'WhatsApp 消息为空',
    'wa.blast_err_wa_msg': '请先填写 WhatsApp 消息或点击生成。',
    'wa.blast_err_email_title': '邮件内容不完整',
    'wa.blast_err_email_msg': '请填写邮件主题和正文，或点击生成。',

    // Standee QR Walk-In
    'standee.modal_title': '现场访客二维码立牌预览',
    'standee.modal_subtitle': '适用于保安室前台的 A4 / A5 即印版设计',
    'standee.generating_qr': '正在生成高分辨率二维码…',
    'standee.copy_link': '复制链接',
    'standee.copied': '已复制！',
    'standee.copy': '复制',
    'standee.guide_title': '保安室立牌使用说明：',
    'standee.guide_desc': '点击“打印立牌”（建议在浏览器打印对话框中勾选“背景图形”），然后放入保安室前台的亚克力立牌架中。',
    'standee.btn_print': '打印立牌',
    'standee.btn_download_standee': '下载立牌',
    'standee.btn_download': '下载二维码',
    'standee.btn_open_form': '打开登记表'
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
    setLang((prev) => (prev === 'id' ? 'en' : prev === 'en' ? 'zh' : 'id'));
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
    if (lang === 'en') {
      if (EXACT_ID_TO_EN[normalized]) {
        return EXACT_ID_TO_EN[normalized];
      }
      const patternTranslated = translatePhraseIdToEn(textToTranslate);
      if (patternTranslated !== textToTranslate) {
        return patternTranslated;
      }
    } else if (lang === 'zh') {
      if (EXACT_ID_TO_ZH[normalized]) {
        return EXACT_ID_TO_ZH[normalized];
      }
      const patternTranslated = translatePhraseIdToZh(textToTranslate);
      if (patternTranslated !== textToTranslate) {
        return patternTranslated;
      }
    }

    // 3. Cek apakah fallback string itu sendiri terdaftar sebagai value di kamus bahasa Indonesia
    for (const [k, val] of Object.entries(DICTIONARY.id)) {
      if (val.toLowerCase() === normalized) {
        if (DICTIONARY[lang]?.[k]) return DICTIONARY[lang][k];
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
