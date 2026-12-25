<div align="center">

<img src="docs/banner.svg" alt="Promtsal: dağınık promt girer, net promt çıkar" width="100%">

**Promtsal dağınık bir promtu netleştirir. Gereksiz kelimeleri atar, cümleleri toparlar ve eksik bilgiyi tahmin etmek yerine sana sorar.**

[![Promtsal'ı aç](https://img.shields.io/badge/Promtsal'%C4%B1_a%C3%A7-2450c0?style=for-the-badge&logo=googlechrome&logoColor=white)](https://cankaragoz11.github.io/promtsal/)

[![Check and deploy](https://github.com/cankaragoz11/promtsal/actions/workflows/pages.yml/badge.svg)](https://github.com/cankaragoz11/promtsal/actions/workflows/pages.yml)
[![Sürüm](https://img.shields.io/github/v/release/cankaragoz11/promtsal)](https://github.com/cankaragoz11/promtsal/releases/latest)
[![Lisans: MIT](https://img.shields.io/github/license/cankaragoz11/promtsal)](LICENSE)
![Vanilla JS](https://img.shields.io/badge/vanilla-JS-f7df1e?logo=javascript&logoColor=black)
![Sunucu yok](https://img.shields.io/badge/sunucu-yok-16674a)

[English](README.md) · Türkçe

</div>

![Örnek bir promtla Promtsal: altı çizili dolgu kelimeleriyle sağlık kontrolü, düzeltilmiş promt, yapılan değişiklikler ve netleştirme soruları](docs/screenshots/desktop-tr.png)

## Hızlı başlangıç

1. **[cankaragoz11.github.io/promtsal](https://cankaragoz11.github.io/promtsal/)** adresini aç.
2. [Google AI Studio](https://aistudio.google.com/apikey)'dan ücretsiz bir Gemini API anahtarı al ve **Ayarlar**'a yapıştır. Anahtarın yoksa ve promtların İngilizce, Almanca ya da İspanyolcaysa, bilgisayardaki Chrome'da **Bu bilgisayar**'ı seçebilirsin ([ayrıntılar](#sss)).
3. Promtunu yapıştır ve **Düzelt**'e bas (ya da <kbd>Ctrl</kbd> + <kbd>Enter</kbd>).

## Özellikler

| ✂️ Temizle ya da güçlendir | ❓ Tahmin etmez, sorar | 🩺 Promt sağlığı |
| --- | --- | --- |
| **Temizle** yazım hatalarını, dolgu kelimeleri ve tekrarları düzeltir, hiçbir şey eklemez. **Güçlendir** ayrıca promtu hedef yapay zekâya göre yapılandırır. | Eksik bilgiler önerilen cevaplarıyla birlikte soru olarak gelir. Cevaplarsan promt cevaplarına göre yeniden yazılır. | API çağırmayan yerel bir kontrol, yazarken dolgu, belirsiz ve tekrarlanan kelimelerin altını çizer ve 0–100 arası puan verir. |
| 🎯 **Hedefler** | 🔍 **Her değişiklik görünür** | 🔐 **Anahtarın sende kalır** |
| Genel, sohbet asistanları, kod ajanları (Claude Code, Cursor, Codex), sistem promtları ve görsel, video ve müzik üreticileri (Midjourney, Veo, Sora, Suno ve dahası). | Fark sekmesi silinen kelimelerin üstünü çizer, eklenenleri vurgular. Kısa bir liste neyin neden değiştiğini söyler. | Sunucu yok. Anahtar tarayıcından doğrudan Google'a gider ve sen "hatırla" demedikçe yalnızca oturum boyunca tutulur. |
| 📋 **Şablonlar ve kurallar** | 💰 **Token ve maliyet** | 🌐 **Dört dil** |
| Hazır şablonlar (hata, özellik, kod inceleme, özet, e-posta, karşılaştırma, sistem promtu, görsel, video, şarkı) ve kendi şablonların. Kalıcı kuralların her düzeltmede uygulanır. | Göndermeden önce tahmin, gönderdikten sonra gerçek token kullanımı ve maliyet. | Arayüz, şablonlar ve promt sağlığı Türkçe, İngilizce, Almanca ve İspanyolca. Çıktı orijinal dilde ya da bu dört dilden birine çevrilmiş. |

**Erişilebilirlik:** her şey klavyeyle kullanılır, sonuçlar ekran okuyucuya duyurulur, Windows karşıtlık temaları desteklenir. Otomatik tarayıcı testleri bunu her push'ta kontrol eder.

Ayrıca: **Karşılaştır** promtu öteki modda da yazıp iki sürümü yan yana gösterir, **Bağlantı** promtu sunucusuz paylaşır, sayfa uygulama olarak kurulabilir.

## Tarayıcı uzantısı

Aynı araç, yazdığın yerde. **ChatGPT, Claude ve Gemini**'de mesaj kutusunun üstünde küçük bir **Promtu düzelt** düğmesi durur. Bas, sonucu kontrol et, soru varsa cevapla; **Bunu kullan** metni kutuya koyar. Başka bir sitede metni seç, sağ tıkla ve Promtsal'ı seç ya da <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>P</kbd>'ye bas.

![Gemini'nin mesaj kutusunun üstündeki Promtsal paneli: düzeltilmiş promt, neyin değiştiği ve yeniden üretme, kopyalama, kullanma düğmeleri](docs/screenshots/extension-tr.png)

- Metni yalnızca sen isteyince okur, kutuya yalnızca **Bunu kullan**'a basınca yazar.
- Anahtar uzantının kendi deposunda durur. Bulunduğun site anahtarı da paneli de göremez.
- Gemini anahtarınla ya da Chrome'un içindeki modelle, aynı dört dilde çalışır.

Chrome Web Mağazası'nda yok. Chrome, Edge ya da Chromium tabanlı başka bir tarayıcıya kurmak bir dakika sürer:

1. **[promtsal-extension.zip](https://github.com/cankaragoz11/promtsal/releases/latest/download/promtsal-extension.zip)** dosyasını indir ve silmeyeceğin bir klasöre çıkar. Tarayıcı onu oradan çalıştırır.
2. `chrome://extensions` sayfasını aç (Edge'de `edge://extensions`) ve **Geliştirici modu**'nu aç.
3. **Paketlenmemiş öğe yükle**'ye bas ve içinde `manifest.json` olan klasörü seç. Ayarlar açılır; anahtarını ekle ya da **Bu bilgisayar**'ı seç.

Kendini güncellemez. Yeni sürüm için klasördeki dosyaları değiştir ve uzantılar sayfasında yenile okuna bas.

## Ekran görüntüleri

| Fark görünümü | Telefon, koyu tema | Ayarlar |
| --- | --- | --- |
| ![Fark sekmesi: silinen kelimeler kırmızı ve üstü çizili, eklenenler yeşil](docs/screenshots/diff-en.png) | ![Telefonda koyu temada Promtsal](docs/screenshots/mobile-dark.png) | ![Gemini anahtarı, model seçimi ve kişisel kuralların olduğu ayarlar](docs/screenshots/settings-en.png) |

## Gizlilik ve güvenlik

- **Sunucu yok, takip yok, üçüncü taraf yok.** Promtsal fontları kendi içinde barındıran, GitHub Pages'te duran statik bir sayfa. Promtlar ve anahtar yalnızca `generativelanguage.googleapis.com` adresine gider. Chrome'un içindeki modeli kullanırsan hiçbir yere gitmez.
- **Anahtar senin.** `sessionStorage`'da durur ve sekmeyi kapatınca silinir. Yalnızca **Bu cihazda hatırla**'yı işaretlersen `localStorage`'a geçer. Tek tıkla silinir. Bu siteye kısıtlanmış anahtarlar çalışır, çünkü Google'a sitenin kökeni gider (sayfa yolu asla gitmez).
- **Kilitli sayfa.** Sıkı bir Content Security Policy başka hiçbir adrese bağlantıya, satır içi scriptlere ve `eval`'e izin vermez. Trusted Types zorunludur, hiçbir şey HTML olarak basılmaz. Sayfa başka bir sitenin çerçevesi içinde çalışmayı reddeder.
- **Paylaşım bağlantısı sunucuya gitmez.** **Bağlantı**, promtu adresin `#` işaretinden sonraki kısmına koyar; tarayıcılar bu kısmı sunucuya göndermez. Bağlantıyı alan herkes promtu okuyabilir, metnin kendisi gibi davran.
- **Geçmiş isteğe bağlı.** Ayarlar'da **Geçmişi ve taslağı sakla**'yı kapatırsan yazdığın hiçbir şey saklanmaz. Başka bir tarayıcıya taşımak için Geçmiş panelinden dosya olarak dışa aktar.
- **Her push'ta kontrol.** CI yayından önce testleri ve güvenlik kontrollerini çalıştırır, sızmış anahtar arar. Actions commit SHA'sıyla sabitlenmiştir. CodeQL ve secret scanning repoyu izler.

Ayrıntılar ve sorun bildirme: [SECURITY.md](SECURITY.md).

## SSS

<details>
<summary><b>Ücretsiz mi?</b></summary>

Promtsal ücretsiz. Gemini API'nin günlük limitli ücretsiz bir katmanı var ve promt düzeltmek için genelde yeterli. Ücretli anahtar kullanırsan sayfa göndermeden önce tahmini, sonra gerçek maliyeti Google'ın yayımladığı fiyatlarla gösterir (fiyatlar en son 23 Aralık 2026'da kontrol edildi, değişebilir).
</details>

<details>
<summary><b>Anahtarsız kullanabilir miyim?</b></summary>

Evet, bilgisayarda Chrome 148 ya da daha yenisiyle. Ayarlar'da **Bu bilgisayar**'ı seçersen Promtsal [Chrome'un içindeki modeli](https://developer.chrome.com/docs/ai/prompt-api) kullanır. Ücretsizdir ve Chrome'un belirttiğine göre yazdıkların Google'a ya da başka birine gönderilmez.

- Chrome modeli bir kez indirir, yaklaşık 4 GB. 22 GB boş disk alanı ve 4 GB'tan fazla belleği olan bir ekran kartı ya da 16 GB RAM gerekir.
- İngilizce, Almanca ve İspanyolca promtlarla çalışır. **Türkçeyi henüz desteklemiyor**, Türkçe için Gemini gerekir.
- Gemini'den çok daha küçük olduğu için yalnızca temizler. Güçlendirmesini istediğimizde olmayan istekler uydurdu.
</details>

<details>
<summary><b>Google promtlarımla ne yapıyor?</b></summary>

Google, **ücretsiz katmanda** gönderilenleri ürünlerini geliştirmek için kullanabileceğini söylüyor. Ücretli katmanda kullanmıyor. Her iki durumda da şifre, kişisel veri ya da gizli bilgi gönderme.
</details>

<details>
<summary><b>Anahtarım geçersiz ya da engelli diyor.</b></summary>

Anahtarı AI Studio'dan eksiksiz kopyaladığını kontrol et. Google Cloud Console'da **Web siteleri** kısıtlaması eklediysen `https://cankaragoz11.github.io/*` adresini içermesi gerekir.
</details>

<details>
<summary><b>Claude ya da OpenAI kullanabilir miyim?</b></summary>

Web sitesi Gemini'yi ya da Chrome'un içindeki modeli kullanıyor. Aynı kod claude.ai için tek dosyalık bir sayfaya da derlenebiliyor (`node scripts/build-artifact.mjs`). Orada açıldığında Claude'u senin claude.ai hesabınla kullanır, anahtar gerekmez.
</details>

<details>
<summary><b>Yazılımcılar için</b></summary>

Bağımlılık yok, site için derleme adımı yok.

```bash
cd web && python -m http.server 8000   # http://localhost:8000 adresini aç
node --test "tests/*.test.mjs"         # motor testleri
node scripts/check.mjs                 # i18n eşleşmesi, CSP kuralları, sır taraması
node scripts/build-artifact.mjs        # claude.ai için dist/promtsal.html
node scripts/build-extension.mjs       # Chrome için dist/extension
```

Proje yapısı ve kurallar [CONTRIBUTING.md](CONTRIBUTING.md) dosyasında.
</details>

## Katkı

Hata bildirimleri ve fikirler [Issues](https://github.com/cankaragoz11/promtsal/issues) bölümüne. Kod katkısı için önce [CONTRIBUTING.md](CONTRIBUTING.md) dosyasını oku.

## Lisans

[MIT](LICENSE). Fontlar (Bricolage Grotesque, Instrument Sans, IBM Plex Mono) [SIL Open Font License 1.1](web/fonts/) ile birlikte sitede barındırılır.
