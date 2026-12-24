# Tuval

Boş bir sayfa. Ne istediğini yazarsın, yapay zekâ bunu bir kutuya çevirir, "Saklayayım mı?" diye sorar. Evet dersen kutu tuvale sabitlenir. Sayfa, konuştukça sana özel bir hâl alır.

- **Canlı:** https://karafft.github.io/tuval/
- **Demo video (81 sn):** https://youtu.be/xCXg_YmeGT0

| Boş tuval | Dolu tuval |
|---|---|
| ![Girişten sonra boş tuval](e2e/goruntuler/bos-tuval.png) | ![Altı kutulu tuval](e2e/goruntuler/dolu-tuval.png) |

## Denemek için

1. Canlı linkte bir kullanıcı adı ve parola belirle. E-posta istenmez.
2. Alttaki satıra yaz: `Final sınavıma 15 Ocak 2027 saat 09:00 için geri sayım koy`
3. Kutuyu sakla, sonra şunları dene: `geri sayıma ilerleme çubuğu ekle`, `İstanbul hava durumu`, `Bugünkü yapılacaklarım: rapor yaz, ekmek al`, `geri sayımı büyüt`
4. Tek cümlede birkaç kutu da isteyebilirsin: `İstanbul hava durumu ve yılbaşına geri sayım`

**Anahtarsız da çalışır.** Üst şeritteki düğme durumu gösterir:

- **Yapay zekâ kapalı:** Varsayılan. Yerel kurallar çalışır: Türkçe kalıpları tanıyan deterministik katman. Yapay zekâ değildir, serbest cümlelerde sınırlıdır.
- **Yapay zekâ açık:** Gemini 3.5 Flash-Lite çalışır. Düğmeye basıp [ücretsiz bir Gemini anahtarı](https://aistudio.google.com/apikey) yapıştırınca devreye girer. Anahtar yalnızca o tarayıcının localStorage'ında durur ve yalnızca Google'a gönderilir.

## Nasıl çalışıyor?

```mermaid
flowchart LR
  A[Cümle] --> B{Anahtar var mı?}
  B -- evet --> C[Gemini<br/>JSON şemalı çıktı]
  B -- hayır --> D[Yerel kurallar]
  C --> E[Komut]
  D --> E
  E --> F{zod doğrulaması}
  F -- uymuyor --> G[Hata mesajı]
  F -- uyuyor --> H[Önizleme]
  H -- Hayır --> I[Kaybolur]
  H -- Evet --> J[Tuval + localStorage]
```

Model HTML ya da kod üretmez. Sekiz kutu türünden birini seçer ve alanlarını doldurur: `note`, `todo`, `countdown`, `link`, `clock`, `weather`, `chart`, `counter`. Kutuyu elle yazılmış React bileşenleri çizer, bu yüzden modelden gelen metin sayfada kod olarak çalışamaz. Bağlantılarda yalnızca `http` ve `https` kabul edilir.

Birkaç bilinçli karar:

- **Tarih uydurulmaz.** "Final sınavıma geri sayım koy" denirse kutu tarihsiz gelir ve tarihi sorar.
- **Kutu geçmişini bilir.** Menüdeki "Geçmiş", kutuyu o hâle getiren cümleleri gösterir.
- **Hata gizlenmez.** Gemini hata verirse sessizce kurallara geçilmez. Kullanıcı "Tekrar dene" ya da "Yapay zekâ olmadan dene" seçer, yazdığı cümle silinmez.

Ayrıntılar: [docs/kararlar.md](docs/kararlar.md)

## Zorunlu özellikler

| # | Nerede? |
|---|---|
| Z1 Giriş | Kullanıcı adı ve parola ile yerel oturum. Her kullanıcının tuvali ayrı. |
| Z2 Boş tuval | İlk girişte hiç kutu yok. |
| Z3 Niyetten kutu | Alttaki satır. Destekleyen tarayıcılarda sesle de söylenebilir. |
| Z4 Onay | Önizleme, "Saklayayım mı?", Evet ya da Hayır. |
| Z5 Pin, taşı, boyutlandır | Üst şeritten sürükle, köşeden boyutlandır. Cümleyle de olur ("notu sağa taşı"); boyut menüden de değişir. |
| Z6 Düzenle ve sil | Kutu menüsünde "İyileştir" ve "Sil", ya da doğrudan cümleyle. |
| Z7 Kalıcılık | Konum, boyut ve içerik localStorage'da. |
| Z8 Canlı yayın | GitHub Pages. Testler geçmeden yayınlanmaz. |
| Z9 Hata yönetimi | Kota, zaman aşımı, ağ kesintisi, geçersiz anahtar ve bozuk çıktı için ayrı Türkçe mesajlar. |

## Teknolojiler

React 19, TypeScript, Vite, zod, react-grid-layout, Phosphor ikonları, Open-Meteo (hava durumu, anahtarsız), Vitest, Playwright.

## Kurulum

```bash
npm ci
npm run dev
```

Node 24 ya da üstü gerekir. Ortam değişkeni gerekmez.

## Testler

```bash
npm test              # birim testleri
npx playwright install chromium
npm run test:e2e      # tarayıcı ve ekran görüntüsü testleri
npm run test:denetim  # yük ve bağımlılık denetimi
npm run eval          # niyet doğruluğu; GEMINI_API_KEY tanımlıysa Gemini de ölçülür
```

| Tür | Sonuç (24 Aralık 2026) |
|---|---|
| Birim | 183/183 |
| Tarayıcı ve ekran görüntüsü | 87/87 |
| Yük ve bağımlılık | 4/4 |


### Niyet doğruluğu

`golden.json` geliştirme sırasında kullanılan 10 niyettir. `holdout.json` kurallar yazılmadan önce ayrılan, kural geliştirirken kullanılmayan 10 niyettir. "Tüm alanlar" sütunu tür ile birlikte beklenen tarih, şehir, madde gibi alanların da birebir tutmasını ister.

| Motor | Set | Tür | Tüm alanlar |
|---|---|---|---|
| Yerel kurallar | golden | 10/10 | 10/10 |
| Yerel kurallar | holdout | 8/10 | 8/10 |

Kuralların kaçırdığı iki cümle ("Şunu unutmayayım: ..." ve "Bugün yapmam gerekenleri yazacağım bir yer") yanlış kutu üretmez, "anlayamadım" yanıtı ve örnekler alır.

**Determinizm:** Model sabit, `temperature: 0`, `seed: 7`, istek ve şema sabit. Gemini 3.6 ve sonrası `temperature` alanını yok saydığı için 3.5 Flash-Lite seçildi. Bu ayarlar farkı azaltır, birebir aynı çıktıyı garanti etmez.

## Maliyet

Ücretsiz katmanda 0. Ücretli katmanda sorgu başına yaklaşık **0,001 dolar** (tahmin: 2.400 girdi ve 150 çıktı token'ı; milyon token başına 0,30 ve 2,50 dolar, Aralık 2026). Tuvalde kutu arttıkça girdi biraz büyür.

## Sınırlar

- Hesaplar ve kutular yalnızca kullanılan tarayıcıda durur, başka cihaza taşınmaz.
- Parola PBKDF2 ile özetlenir, ama yerel oturum aynı bilgisayara erişen birine karşı güvenlik sağlamaz. Amacı tuvalleri ayırmaktır.
- Sesli giriş, tarayıcının konuşma tanıma hizmetini kullanır.
