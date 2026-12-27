# 🔥 The Floor is Lava: Rumah!

Game 3D *survival parkour* di browser bertema rumah klasik — loncat antar sofa, meja makan, kulkas, sampai kasur loteng sebelum lantai berubah menjadi lava dan terus naik!

🎮 **Main langsung:** https://assajjade.github.io/the-floor-is-lava/

## ✨ Fitur
- **Map Rumah 3D Bertingkat (Endless)**
  - **Ruang Tamu & Dapur**: meja kopi, sofa empuk dengan bantal lompat, kursi makan, *kitchen island*, dan kulkas 2 pintu
  - **Balkon Kamar Tidur**: kasur *king size* super *bounce*, meja belajar PC, dan lemari pakaian
  - **Loteng & Kipas Angin**: platform bilah kipas berputar dan koper tumpuk
  - **Menara Rumah Raksasa**: lantai furnitur baru otomatis terbentuk saat ketinggian bertambah
- **Shader Lava 3D Animasi**: gelombang magma, partikel bara api, efek suara gemuruh, serta mode beku (es) saat mengambil *power-up*
- **Kontrol Responsif**: *double jump*, *coyote time*, *jump buffering*, *drop shadow* pendaratan, mode *Third-Person* / *First-Person*, dan kontrol layar sentuh untuk HP
- **Power-up & Skor Tinggi**: koin emas dengan *combo multiplier*, **Es Batu** (bekuin lava), **Super Lompat**, dan **Perisai Lava**, plus penyimpanan rekor lokal otomatis (`localStorage`)
- **Zero Build Step**: Three.js sudah dibundel lokal di folder `vendor/` dan seluruh tekstur serta efek suara dibuat secara prosedural

## 🎮 Kontrol
| Tombol | Aksi |
| --- | --- |
| `WASD` / Panah | Gerak |
| `Spasi` | Lompat & 2× lompat (*double jump*) |
| `Shift` | Lari cepat |
| `Klik & seret mouse` / `Q` & `E` | Putar kamera (klik 2× untuk mengunci mouse) |
| `V` | Ganti kamera *Third-Person* / *First-Person* |
| `R` | Mulai ulang instan |
| `P` / `Esc` | Jeda |
| `M` | Bisu / nyalakan suara |

## 🚀 Cara Menjalankan Secara Lokal
```bash
node server.js
```
Lalu buka `http://localhost:5173` di browser.

## 🛠️ Teknologi
- HTML5, CSS3, Vanilla JavaScript (ES Modules)
- [Three.js](https://threejs.org/) (dibundel di `vendor/`)
- Web Audio API (efek suara prosedural)
- Custom GLSL Shader (animasi lava & es)
