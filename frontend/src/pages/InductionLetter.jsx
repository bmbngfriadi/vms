import React, { useEffect, useState } from 'react';
import {
  FileDown,
  Eye,
  Plus,
  Trash2,
  RotateCcw,
  Loader2,
  FileCheck2,
  HardHat,
  Users,
  Calendar,
  FileText,
  Sparkles,
  Check,
  X,
  Upload
} from 'lucide-react';
import { endpoints, errMsg, todayISO } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';

const CATEGORY_OPTIONS = [
  { key: 'karyawan_baru', label: 'Karyawan Baru' },
  { key: 'training', label: 'Training' },
  { key: 'mutasi', label: 'Mutasi' },
  { key: 'subcont', label: 'Subcont' },
  { key: 'tamu', label: 'Tamu' },
  { key: 'dll', label: 'dll' }
];

const DOCUMENT_OPTIONS = [
  { key: 'surat_tugas', label: 'Surat Tugas' },
  { key: 'surat_kesepakatan_kerja', label: 'Surat Kesepakatan Kerja' },
  { key: 'berkas_lamaran', label: 'Berkas Lamaran' },
  { key: 'id', label: 'ID' },
  { key: 'surat_keterangan_sehat', label: 'Surat Keterangan Sehat' },
  { key: 'dll', label: 'dll' }
];

const STATUS_SUGGESTIONS = ['Kontrak', 'Permanent', 'THL', 'Subcont', 'Tamu', 'Lain2'];

const emptyParticipant = () => ({
  nama: '',
  perusahaan: '',
  jabatan: '',
  areaKerja: '',
  namaPengawas: '',
  statusKaryawan: '',
  ket: ''
});

function createInitialForm() {
  return {
    site: 'Plant Batam',
    categories: ['tamu'],
    participants: [emptyParticipant()],
    apdSafetyHelmet: '',
    apdSafetyShoes: '',
    apdOther: '',
    documents: ['id'],
    city: 'Batam',
    letterDate: todayISO(),
    preparedByName: '',
    approvedByName: '',
    preparedBySignature: '',
    approvedBySignature: ''
  };
}

function fileToSignatureDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file) return resolve('');
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file tanda tangan'));
    reader.onload = () => {
      const raw = String(reader.result || '');
      // Jika sudah PNG atau JPG/JPEG, langsung gunakan (menjaga transparansi PNG)
      if (/^data:image\/(png|jpe?g);base64,/i.test(raw)) {
        return resolve(raw);
      }
      // Konversi format gambar lain (mis. WebP) ke PNG via canvas
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tanda tangan tidak didukung. Gunakan PNG atau JPG.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = raw;
    };
    reader.readAsDataURL(file);
  });
}

export default function InductionLetter() {
  const { user } = useAuth();
  const [form, setForm] = useState(createInitialForm);
  const [visits, setVisits] = useState([]);
  const [selectedVisitId, setSelectedVisitId] = useState('');
  const [busyAction, setBusyAction] = useState(null); // 'download' | 'preview' | null
  const [error, setError] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');

  useEffect(() => {
    endpoints
      .visits({ limit: 50 })
      .then((res) => {
        const list = Array.isArray(res) ? res : res?.data || [];
        setVisits(list);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const toggleInList = (field, key) => {
    setForm((curr) => {
      const exists = curr[field].includes(key);
      return {
        ...curr,
        [field]: exists ? curr[field].filter((item) => item !== key) : [...curr[field], key]
      };
    });
  };

  const updateParticipant = (idx, field, value) => {
    setForm((curr) => {
      const next = curr.participants.map((row, i) => (i === idx ? { ...row, [field]: value } : row));
      return { ...curr, participants: next };
    });
  };

  const addParticipant = () => {
    setForm((curr) => ({
      ...curr,
      participants: [...curr.participants, emptyParticipant()]
    }));
  };

  const removeParticipant = (idx) => {
    setForm((curr) => {
      if (curr.participants.length <= 1) {
        return { ...curr, participants: [emptyParticipant()] };
      }
      return {
        ...curr,
        participants: curr.participants.filter((_, i) => i !== idx)
      };
    });
  };

  const handleImportFromVisit = (visitId) => {
    setSelectedVisitId(visitId);
    if (!visitId) return;
    const v = visits.find((item) => item.id === visitId);
    if (!v) return;

    const guests =
      Array.isArray(v.guestNames) && v.guestNames.length > 0
        ? v.guestNames
        : [{ name: v.visitorName || '' }];

    const areaLabel =
      v.destinationArea === 'PLANT_WORK'
        ? v.department?.name || 'Area Pabrik'
        : v.department?.name || 'Area Kantor';

    const importedRows = guests.map((g, idx) => ({
      nama: typeof g === 'object' ? g.name || '' : String(g || ''),
      perusahaan: v.company || '',
      jabatan: idx === 0 ? 'Penanggung Jawab' : 'Rekan / Teknisi',
      areaKerja: areaLabel,
      namaPengawas: v.picName || '',
      statusKaryawan: v.destinationArea === 'PLANT_WORK' ? 'Subcont' : 'Tamu',
      ket: v.workDescription || v.purpose || ''
    }));

    setForm((curr) => ({
      ...curr,
      categories: v.destinationArea === 'PLANT_WORK' ? ['subcont'] : ['tamu'],
      participants: importedRows.length > 0 ? importedRows : [emptyParticipant()],
      apdSafetyHelmet: `${importedRows.length} pcs`,
      preparedByName: curr.preparedByName || user?.name || ''
    }));
  };

  const handleSignatureUpload = async (field, e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Ukuran file tanda tangan maksimal 5 MB.');
      return;
    }
    try {
      setError('');
      const dataUrl = await fileToSignatureDataUrl(file);
      setForm((c) => ({ ...c, [field]: dataUrl }));
    } catch (err) {
      setError(err.message || 'Gagal memuat file tanda tangan');
    }
  };

  const buildPayload = () => {
    const [yyyy = '', mm = '', dd = ''] = (form.letterDate || todayISO()).split('-');
    return {
      site: form.site,
      categories: form.categories,
      participants: form.participants.map((p, idx) => ({
        no: String(idx + 1),
        ...p
      })),
      apdSafetyHelmet: form.apdSafetyHelmet,
      apdSafetyShoes: form.apdSafetyShoes,
      apdOther: form.apdOther,
      documents: form.documents,
      city: form.city,
      dateDay: dd,
      dateMonth: mm,
      dateYear: yyyy,
      preparedByName: form.preparedByName,
      approvedByName: form.approvedByName,
      preparedBySignature: form.preparedBySignature,
      approvedBySignature: form.approvedBySignature
    };
  };

  const generatePdf = async (mode = 'download') => {
    setError('');
    setBusyAction(mode);
    try {
      const res = await endpoints.generateInductionLetterPdf(buildPayload());
      const blob = new Blob([res.data], { type: 'application/pdf' });

      if (mode === 'preview') {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        const url = URL.createObjectURL(blob);
        setPreviewUrl(url);
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const safeSite = (form.site || 'Batam').replace(/[^a-zA-Z0-9_-]+/g, '_');
        a.href = url;
        a.download = `FM-SHE-36_Surat_Pengantar_Induksi_K3L_${safeSite}_${form.letterDate || todayISO()}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      }
    } catch (err) {
      setError(errMsg(err, 'Gagal membuat PDF Surat Pengantar Induksi K3L'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleReset = () => {
    setForm(createInitialForm());
    setSelectedVisitId('');
    setError('');
  };

  return (
    <div className="space-y-5 w-full min-w-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
              Generate Surat Pengantar Induksi K3L
            </h1>
            <span className="text-[10.5px] font-mono font-bold px-2 py-0.5 rounded-md bg-brand-50 text-brand-700 border border-brand-200 dark:bg-brand-950/60 dark:text-brand-300 dark:border-brand-900/60">
              Form No : FM-SHE-36
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Isi seluruh data formulir di bawah ini untuk menghasilkan PDF resmi FM-SHE-36 sesuai format standar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="btn-ghost text-xs py-2 px-3 rounded-xl font-bold"
            disabled={Boolean(busyAction)}
          >
            <RotateCcw size={14} /> Reset
          </button>
          <button
            type="button"
            onClick={() => generatePdf('preview')}
            className="btn-ghost text-xs py-2 px-3.5 rounded-xl font-bold text-brand-600 dark:text-brand-400"
            disabled={Boolean(busyAction)}
          >
            {busyAction === 'preview' ? <Loader2 size={14} className="animate-spin" /> : <Eye size={14} />}
            Preview PDF
          </button>
          <button
            type="button"
            onClick={() => generatePdf('download')}
            className="btn-primary text-xs py-2 px-4 rounded-xl font-bold"
            disabled={Boolean(busyAction)}
          >
            {busyAction === 'download' ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />}
            Export PDF (FM-SHE-36)
          </button>
        </div>
      </div>

      {error && (
        <div className="card p-3.5 text-xs text-red-600 dark:text-red-400 bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-900/60">
          {error}
        </div>
      )}

      {/* Quick Auto-fill dari Data Kunjungan VMS */}
      <div className="card p-4 bg-slate-50/70 dark:bg-slate-900/60">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
          <div className="md:col-span-1 flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0">
              <Sparkles size={16} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                Isi Otomatis dari Kunjungan VMS
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Opsional — pilih kunjungan untuk mengisi tabel peserta otomatis.
              </div>
            </div>
          </div>
          <div className="md:col-span-2 min-w-0">
            <select
              className="input text-xs py-2"
              value={selectedVisitId}
              onChange={(e) => handleImportFromVisit(e.target.value)}
            >
              <option value="">— Pilih data kunjungan (atau isi manual di bawah) —</option>
              {visits.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.visitNumber} · {v.visitorName} ({v.company || 'Pribadi'}) · {v.numberOfVisitors || 1} org —{' '}
                  {v.department?.name || '-'}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* SECTION 1: Kepada & Kategori Peserta */}
      <div className="card p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
          <FileText size={16} className="text-brand-500 shrink-0" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            1. Tujuan &amp; Kategori Peserta Induksi
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="min-w-0">
            <label className="label">Kepada: SHE Section Site</label>
            <input
              type="text"
              className="input text-sm"
              placeholder="Contoh: Plant Batam"
              value={form.site}
              onChange={(e) => setForm((c) => ({ ...c, site: e.target.value }))}
            />
          </div>

          <div className="md:col-span-2 min-w-0">
            <label className="label">
              Kategori Peserta{' '}
              <span className="font-normal text-slate-400">
                (Yang tidak dipilih akan otomatis dicoret pada PDF)
              </span>
            </label>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_OPTIONS.map((opt) => {
                const active = form.categories.includes(opt.key);
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => toggleInList('categories', opt.key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-brand-500 text-white border-brand-500 shadow-2xs'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300 line-through decoration-slate-400'
                    }`}
                  >
                    {active && <Check size={13} strokeWidth={2.5} />}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2: Tabel Peserta Induksi */}
      <div className="card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 min-w-0">
            <Users size={16} className="text-brand-500 shrink-0" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              2. Daftar Peserta Induksi K3L ({form.participants.length} Orang)
            </h2>
          </div>
          <button
            type="button"
            onClick={addParticipant}
            className="btn-ghost text-xs py-1.5 px-3 rounded-lg font-bold text-brand-600 dark:text-brand-400"
          >
            <Plus size={14} /> Tambah Baris
          </button>
        </div>

        {form.participants.length > 5 && (
          <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 rounded-lg px-3 py-2">
            Format resmi FM-SHE-36 memuat 5 baris per halaman. Sistem akan otomatis membuat{' '}
            <b>{Math.ceil(form.participants.length / 5)} halaman PDF</b> dengan format yang sama persis.
          </div>
        )}

        <datalist id="status-karyawan-options">
          {STATUS_SUGGESTIONS.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>

        <div className="space-y-3">
          {form.participants.map((row, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Peserta #{idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() => removeParticipant(idx)}
                  className="text-xs text-slate-400 hover:text-red-600 dark:hover:text-red-400 inline-flex items-center gap-1 p-1 rounded"
                  title="Hapus baris"
                >
                  <Trash2 size={14} />
                  <span className="hidden sm:inline">Hapus</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Nama
                  </label>
                  <input
                    type="text"
                    className="input text-xs py-2"
                    placeholder="Nama lengkap peserta"
                    value={row.nama}
                    onChange={(e) => updateParticipant(idx, 'nama', e.target.value)}
                  />
                </div>

                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Perusahaan
                  </label>
                  <input
                    type="text"
                    className="input text-xs py-2"
                    placeholder="Nama perusahaan / instansi"
                    value={row.perusahaan}
                    onChange={(e) => updateParticipant(idx, 'perusahaan', e.target.value)}
                  />
                </div>

                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Jabatan
                  </label>
                  <input
                    type="text"
                    className="input text-xs py-2"
                    placeholder="Contoh: Teknisi / Helper"
                    value={row.jabatan}
                    onChange={(e) => updateParticipant(idx, 'jabatan', e.target.value)}
                  />
                </div>

                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Area Kerja
                  </label>
                  <input
                    type="text"
                    className="input text-xs py-2"
                    placeholder="Contoh: Area Packer / Silo"
                    value={row.areaKerja}
                    onChange={(e) => updateParticipant(idx, 'areaKerja', e.target.value)}
                  />
                </div>

                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Nama Pengawas
                  </label>
                  <input
                    type="text"
                    className="input text-xs py-2"
                    placeholder="Nama PIC / pengawas"
                    value={row.namaPengawas}
                    onChange={(e) => updateParticipant(idx, 'namaPengawas', e.target.value)}
                  />
                </div>

                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Status Karyawan (Kontrak/Permanent/THL/Lain2)
                  </label>
                  <input
                    type="text"
                    list="status-karyawan-options"
                    className="input text-xs py-2"
                    placeholder="Kontrak / Permanent / THL / Lain2"
                    value={row.statusKaryawan}
                    onChange={(e) => updateParticipant(idx, 'statusKaryawan', e.target.value)}
                  />
                </div>

                <div className="sm:col-span-2 min-w-0">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Ket (Keterangan)
                  </label>
                  <input
                    type="text"
                    className="input text-xs py-2"
                    placeholder="Keterangan tambahan / rincian pekerjaan"
                    value={row.ket}
                    onChange={(e) => updateParticipant(idx, 'ket', e.target.value)}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* SECTION 3: APD & Dokumen Lampiran */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <HardHat size={16} className="text-brand-500 shrink-0" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              3. APD yang Perlu Disediakan
            </h2>
          </div>

          <div>
            <label className="label">Safety Helmet — Jumlah</label>
            <input
              type="text"
              className="input text-sm"
              placeholder="Contoh: 5 pcs"
              value={form.apdSafetyHelmet}
              onChange={(e) => setForm((c) => ({ ...c, apdSafetyHelmet: e.target.value }))}
            />
          </div>

          <div>
            <label className="label">Safety Shoes — Jumlah &amp; Ukuran</label>
            <input
              type="text"
              className="input text-sm"
              placeholder="Contoh: 3 pasang (Uk. 40, 42, 43)"
              value={form.apdSafetyShoes}
              onChange={(e) => setForm((c) => ({ ...c, apdSafetyShoes: e.target.value }))}
            />
          </div>

          <div>
            <label className="label">APD Lain — Jumlah / Keterangan</label>
            <input
              type="text"
              className="input text-sm"
              placeholder="Contoh: 5 Rompi High-Vis, 5 Kacamata Safety"
              value={form.apdOther}
              onChange={(e) => setForm((c) => ({ ...c, apdOther: e.target.value }))}
            />
          </div>
        </div>

        <div className="card p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <FileCheck2 size={16} className="text-brand-500 shrink-0" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              4. Lampiran Dokumen &amp; Pengesahan
            </h2>
          </div>

          <div>
            <label className="label">
              Dokumen Terkait Terlampir{' '}
              <span className="font-normal text-slate-400">
                (Yang tidak dipilih otomatis dicoret pada PDF)
              </span>
            </label>
            <div className="flex flex-wrap gap-2">
              {DOCUMENT_OPTIONS.map((opt) => {
                const active = form.documents.includes(opt.key);
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => toggleInList('documents', opt.key)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300 line-through decoration-slate-400'
                    }`}
                  >
                    {active && <Check size={13} strokeWidth={2.5} />}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="min-w-0">
              <label className="label">Kota</label>
              <input
                type="text"
                className="input text-sm"
                placeholder="Batam"
                value={form.city}
                onChange={(e) => setForm((c) => ({ ...c, city: e.target.value }))}
              />
            </div>
            <div className="min-w-0">
              <label className="label flex items-center gap-1">
                <Calendar size={13} /> Tanggal Surat
              </label>
              <input
                type="date"
                className="input text-sm"
                value={form.letterDate}
                onChange={(e) => setForm((c) => ({ ...c, letterDate: e.target.value }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="min-w-0 space-y-2">
              <div>
                <label className="label">Dibuat oleh (HCGA Dept.)</label>
                <input
                  type="text"
                  className="input text-sm"
                  placeholder="Nama petugas HCGA (opsional)"
                  value={form.preparedByName}
                  onChange={(e) => setForm((c) => ({ ...c, preparedByName: e.target.value }))}
                />
              </div>
              <div className="p-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Tanda Tangan HCGA Dept.
                  </span>
                  {form.preparedBySignature && (
                    <button
                      type="button"
                      onClick={() => setForm((c) => ({ ...c, preparedBySignature: '' }))}
                      className="text-[11px] font-semibold text-red-600 hover:underline inline-flex items-center gap-0.5"
                    >
                      <X size={12} /> Hapus
                    </button>
                  )}
                </div>
                {form.preparedBySignature ? (
                  <div className="h-16 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center p-1.5">
                    <img
                      src={form.preparedBySignature}
                      alt="Tanda Tangan HCGA Dept."
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                ) : (
                  <label className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-brand-400 hover:text-brand-600 cursor-pointer transition-colors">
                    <Upload size={14} />
                    <span>Attach TTD HCGA (PNG/JPG)</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => handleSignatureUpload('preparedBySignature', e)}
                    />
                  </label>
                )}
              </div>
            </div>

            <div className="min-w-0 space-y-2">
              <div>
                <label className="label">Mengetahui (SHE Dept.)</label>
                <input
                  type="text"
                  className="input text-sm"
                  placeholder="Nama petugas SHE (opsional)"
                  value={form.approvedByName}
                  onChange={(e) => setForm((c) => ({ ...c, approvedByName: e.target.value }))}
                />
              </div>
              <div className="p-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Tanda Tangan SHE Dept.
                  </span>
                  {form.approvedBySignature && (
                    <button
                      type="button"
                      onClick={() => setForm((c) => ({ ...c, approvedBySignature: '' }))}
                      className="text-[11px] font-semibold text-red-600 hover:underline inline-flex items-center gap-0.5"
                    >
                      <X size={12} /> Hapus
                    </button>
                  )}
                </div>
                {form.approvedBySignature ? (
                  <div className="h-16 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center p-1.5">
                    <img
                      src={form.approvedBySignature}
                      alt="Tanda Tangan SHE Dept."
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                ) : (
                  <label className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-brand-400 hover:text-brand-600 cursor-pointer transition-colors">
                    <Upload size={14} />
                    <span>Attach TTD SHE (PNG/JPG)</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => handleSignatureUpload('approvedBySignature', e)}
                    />
                  </label>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Action Bar */}
      <div className="card p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Hasil ekspor menggunakan template resmi <b>FM-SHE-36</b> sehingga tata letak, header, tabel, dan catatan kaki sama persis 100%.
        </p>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => generatePdf('preview')}
            className="btn-ghost text-xs py-2.5 px-4 rounded-xl font-bold flex-1 sm:flex-initial justify-center"
            disabled={Boolean(busyAction)}
          >
            {busyAction === 'preview' ? <Loader2 size={15} className="animate-spin" /> : <Eye size={15} />}
            Preview PDF
          </button>
          <button
            type="button"
            onClick={() => generatePdf('download')}
            className="btn-primary text-xs py-2.5 px-5 rounded-xl font-bold flex-1 sm:flex-initial justify-center"
            disabled={Boolean(busyAction)}
          >
            {busyAction === 'download' ? <Loader2 size={15} className="animate-spin" /> : <FileDown size={15} />}
            Export PDF (FM-SHE-36)
          </button>
        </div>
      </div>

      {/* Modal Preview PDF */}
      {previewUrl && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-4xl h-[88vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                Preview — FM-SHE-36 Surat Pengantar Induksi K3L
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => generatePdf('download')}
                  className="btn-primary text-xs py-1.5 px-3 rounded-lg font-bold"
                >
                  <FileDown size={14} /> Unduh PDF
                </button>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(previewUrl);
                    setPreviewUrl('');
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <iframe
              src={previewUrl}
              title="Preview Surat Pengantar Induksi K3L"
              className="flex-1 w-full bg-slate-100"
            />
          </div>
        </div>
      )}
    </div>
  );
}
