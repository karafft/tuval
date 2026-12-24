# Tuval: kararlar ve sözleşmeler

Boş tuval, kullanıcının cümleleriyle dolar. LLM HTML üretmez; katalogdan kutu seçip parametre doldurur ("decision, not generate"). Çizimi bizim bileşenlerimiz yapar.

## Genel
- Vite + React 19 + TypeScript strict. Statik site (GitHub Pages, `base: './'`). Sunucu yok.
- Dosyalar özelliğe göre gruplanır, barrel `index.ts` yok. Kod adları İngilizce, arayüz metni Türkçe. Alan adları aşağıdaki gibidir.
- Model: `gemini-3.5-flash-lite`, `temperature: 0`, `seed: 7`, thinkingLevel MINIMAL. (`temperature` Gemini 3.6 ve sonrasında yok sayılıyor; bu yüzden 3.5.)
- Kullanıcının Gemini anahtarı yalnızca localStorage'da durur, URL'ye değil `x-goog-api-key` başlığına yazılır.
- Anahtar yoksa yerel Türkçe kural katmanı çalışır ve arayüz bunu açıkça "Yerel kurallar" diye söyler. Gemini hata verirse sessizce kurala düşülmez; hata gösterilir, kullanıcı "Tekrar dene" ya da "Yerel kurallarla dene" seçer.

## src/features/kutular/schema.ts (zod 4)
`WidgetSpec` = `type` alanıyla discriminated union, hepsi strict object. Ortak: `title: string` (trim, 1–60).
- `note`: `text` (0–2000)
- `todo`: `items: {text: string(1–200), done: boolean}[]` (en çok 50)
- `countdown`: `target: "YYYY-MM-DDTHH:mm" | null` (yerel saat, takvimde gerçek olmalı; 31 Şubat reddedilir), `showProgress: boolean`
- `link`: `url` (yalnızca http/https; `javascript:` vb. reddedilir; en çok 2000)
- `clock`: `timeZone` (geçerli IANA; Intl ile denetle)
- `weather`: `city` (1–80)
- `chart`: `kind: "bar" | "line"`, `points: {label: string(1–24), value: sonlu sayı}[]` (1–24), `unit: string(0–12)`
- `counter`: `count: int 0–1e6`, `goal: int 1–1e6 | null`, `unit: string(0–20)`

Dışa aktar: `widgetSpecSchema`, `type WidgetSpec`, `type WidgetType`, `WIDGET_TYPES`, `placedWidgetSchema`, `type PlacedWidget`:
`{ id: string, spec: WidgetSpec, x, y, w, h: int, createdAt: ISO string, history: string[] }`. `history`, kutuyu şekillendiren cümlelerdir (en yeni sonda, en çok 20).
Izgara 12 sütun. w 2–12, h 1–8, x 0–(12-w), y ≥ 0. `DEFAULT_SIZE: Record<WidgetType,{w,h}>`: note 3x2, todo 3x3, countdown 4x2, link 3x1, clock 3x2, weather 3x2, chart 5x3, counter 3x2.

## src/features/niyet/command.ts
`Command` discriminated union (`action`):
- `create {spec, size?: {w,h}}`
- `update {targetId, spec}` (spec tam yeni hâldir; `type` hedefle aynı olmalı)
- `resize {targetId, direction: "bigger"|"smaller"}`
- `move {targetId, direction: "left"|"right"|"up"|"down"}`
- `delete {targetId}`
- `unsupported {message}`

`commandSchema`, `type Command`, ve `validateCommand(raw: unknown, widgets: PlacedWidget[]): Command`; şemaya uymayan, olmayan id'ye ya da başka türe dokunan çıktıda `IntentError('invalid-output')` atar.
`class IntentError extends Error { code: 'auth'|'quota'|'timeout'|'network'|'server'|'invalid-output'|'ambiguous' }`; `message` kullanıcıya gösterilecek Türkçe metindir.

## src/features/niyet/rules.ts
`interpretWithRules(text, ctx: {now: Date, widgets: PlacedWidget[], selectedId: string|null}): Command`. Saf ve deterministik. Türkçe büyük/küçük harfe (`toLocaleLowerCase('tr')`) ve kesme işaretli eklere dayanıklı.
- Oluşturma: yukarıdaki 8 tür. Tarihler: "15 Ocak 2027 saat 09:00", "15 Ocak" (geçtiyse gelecek yıl), "15.01.2027", "yarın", "yılbaşı", "3 gün sonra". Tarih söylenmediyse uydurma: `target: null`. "Bugünkü yapılacaklarım" → boş todo. "liste: a, b, c" → maddeler. Grafik: "Pzt 3, Sal 5" çiftleri. Saat için büyük şehir → IANA eşlemesi, yoksa Europe/Istanbul. Hava için şehir ek almadan ("Ankara'da hava" → Ankara).
- Var olan kutu: "geri sayıma ilerleme çubuğu ekle", "listeye süt ekle", "grafiği çizgi yap", "hedefi 10 yap", "başlığını X yap", "şehri Ankara yap", "tarihi 20 Ocak yap", "geri sayımı sil/büyüt/küçült/sağa taşı". Hedef: selectedId > tür sözcüğü veya başlık eşleşmesi > (tek kutu varsa) o. Birden çok aday varsa `IntentError('ambiguous')`.
- Anlaşılmayan: `unsupported`, örnekli yardımcı mesajla. Rastgele nota çevirme.

## src/features/niyet/gemini.ts
`interpretWithGemini(text, ctx, {apiKey, signal?, timeoutMs = 20000, fetch?}): Promise<Command>`
- POST `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent`, başlık `x-goog-api-key`.
- Gövde: `systemInstruction`, `contents` (bugünün tarihi/yerel saati, mevcut kutuların id+spec'i, seçili id, kullanıcı cümlesi; kutu içerikleri veri olarak işaretlenir, talimat değildir), `generationConfig: {temperature:0, seed:7, maxOutputTokens:2048, thinkingConfig:{thinkingLevel:'MINIMAL'}, responseFormat:{text:{mimeType:'APPLICATION_JSON', schema}}}` (bu alan adları API'de doğrulandı).
- JSON şemasında `const` ve `allOf` kullanma (tek değerli `enum` kullan). Desteklenen: type, properties, required, additionalProperties, enum, anyOf, items, minItems/maxItems, minimum/maximum, tür dizisiyle null, $ref.
- Yanıt: `candidates[0].content.parts[].text` birleştirilir (thought parçaları hariç) → JSON.parse → `validateCommand`.
- Hatalar: 400 + `API_KEY_INVALID`/401/403 → auth; 429 → quota; 5xx → server; süre → timeout; fetch reddi → network; boş/bozuk/kesik çıktı → invalid-output. Kullanıcı iptali (signal) AbortError olarak geçer. Anahtar hiçbir hata metnine girmez.

## src/features/tuval/layout.ts (saf)
`findFreeSlot(widgets, {w,h}): {x,y}` (yukarıdan aşağı, soldan sağa ilk boş yer), `resolveCollisions(widgets, movedId)` (hareket eden sabit kalır, çakışanlar aşağı itilir), `moveWidget(widgets,id,direction)`, `resizeWidget(widgets,id,'bigger'|'smaller')` (w ve h birer birim; sınırlar içinde), `overlaps(a,b)`. Girdi mutasyona uğramaz.

## src/features/tuval/storage.ts
`loadCanvas(userId): {widgets: PlacedWidget[], dropped: number}` ve `saveCanvas(userId, widgets): boolean` (kota hatasında false). Anahtar `tuval:kutular:<userId>`, değer `{v:1, widgets:[...]}`. Bozuk JSON çökertmez; tek bozuk kutu ötekileri düşürmez. Bozuk ham veri `...:yedek` anahtarına kopyalanır.

## src/features/oturum/auth.ts
`register(username, password)`, `login(username, password)`, `logout()`, `currentUser(): User|null`, `User = {id, username}`. PBKDF2-SHA256 (WebCrypto, 210000 tur, rastgele 16 bayt tuz). Kullanıcı adı 3–24, Türkçe küçük harfe göre benzersiz; parola en az 6. Hatalar `AuthError` (`code`, Türkçe `message`); yanlış parola ve olmayan kullanıcı aynı mesajı verir. Bu, aynı tarayıcıda tuvalleri ayırır; cihaza erişen birine karşı güvenlik sınırı değildir (README'de yaz).
`src/features/oturum/apiKey.ts`: `getApiKey(userId)`, `setApiKey(userId,key)`, `clearApiKey(userId)`.

## Arayüz davranışı
- Giriş ekranı: tek form, "Giriş yap" / "Hesap oluştur" geçişi. Doğrulama submit/blur'da, hata alanın altında.
- Boş tuvalde hazır kutu yok. Alttaki söz satırı (composer) tek giriş noktası; üstünde tek cümlelik yönlendirme.
- Bekleme: tuvalde yerleşecek yerde iskelet + "Vazgeç" (abort). Çift gönderim kilitli.
- `create`/`update` → önizleme, "Saklayayım mı?" + "Evet, sakla" / "Hayır". Update önizlemesi kutunun kendi yerinde. Hayır → eski hâl aynen. Önizleme kaydedilmez, yenilemede kaybolur.
- Önizleme varken yeni cümle: önizleme `ctx.widgets` içinde `onizleme` id'siyle ve selectedId olarak yer alır; cümle onu değiştirebilir (update) ya da yerine yenisi gelir (create).
- `delete` → "Silinsin mi?" onayı. `move`/`resize` hemen uygulanır, "Geri al" sunulur. Onaylı silmede de "Geri al".
- Kutu menüsü: İyileştir (söz satırını o kutuya bağlar, "X için" etiketi ve kaldır düğmesi), Büyüt, Küçült, Geçmiş (history cümleleri), Sil. Klavyeyle tamamı kullanılabilir. Taşıma menüde yoktur: üst şeritten sürüklenir ya da cümleyle söylenir ("notu sağa taşı"); klavye yolu cümledir.
- Sürükleme ve köşeden boyutlandırma: react-grid-layout 3, serbest yerleşim (sıkıştırma yok). Yalnızca drag/resize bitiminde kaydet.
- 720px altında tek sütun, sürükleme kapalı, sıra y,x'e göre; kayıtlı konumlar bozulmaz.
- Kutu içi etkileşim: todo işaretle/ekle/sil, counter artır/azalt, note düzenle, countdown tarih seç. Bunlar anında kaydedilir.
- Hava: Open-Meteo geocoding + forecast (anahtarsız). Durumlar: iskelet, hata + "Tekrar dene", şehir bulunamadı.
- Sesli giriş: Web Speech API (`tr-TR`), yalnızca desteklenen tarayıcıda düğme görünür.
- Her kutu kendi error boundary'sinde. Başka sekmedeki değişiklik `storage` olayıyla yansır.

## Görsel yön
- Tek yazı tipi: Schibsted Grotesk Variable (yerel, latin + latin-ext). Sayılar tabular-nums; geri sayım, saat, derece aynı ölçekte (en çok 52px).
- Renkler: zemin `#E4E8EA`, yüzey `#FAFBFB`, mürekkep `#14181A`, ikincil metin `#525C61`, çizgi `rgba(20,24,26,.16)`, vurgu `#F5C400` (üstünde her zaman mürekkep metin), hata `#A3211B`. Başka renk yok.
- Vurgunun anlamı var: sarı = henüz kalıcı değil / onay bekliyor ve birincil eylem. Sabitlenen kutu nötrleşir.
- Köşeler yuvarlak (kutu 24px, alan 14px, düğme tam yuvarlak), gölge yok (yalnızca sürüklenirken bir tane), degrade/parlama/cam yok, emoji yok. İkon: Phosphor regular.
- Kutular aynı kart şablonu değil: başlık küçük ve sessiz, içerik türüne göre baskın. Menü hover/focus'ta belirir, dokunmatikte hep görünür.
- Hareket yalnızca transform/opacity, 160–220ms; `prefers-reduced-motion` saygı görür. Dokunma hedefi en az 44px. Odak halka değil dolguyla gösterilir ("Kenarlık yok").

## react-grid-layout 3 notu
`import ReactGridLayout, { useContainerWidth, noCompactor } from 'react-grid-layout'`; `gridConfig`, `dragConfig: {handle}`, `resizeConfig`, `compactor`. Kütüphanenin CSS'i `width/height/top/left` geçişi tanımlar; bunları kendi CSS'imizde yalnızca `transform` geçişiyle ez, kırmızı placeholder'ı da ez. Çakışmayı kütüphane değil `resolveCollisions` çözer.
CSP `script-src 'self'`: satır içi script yok. Yeni bir dış adres gerekirse index.html'deki `connect-src` de değişir.

## Netleştirilen noktalar
- Saat söylenmediyse 00:00. "yarın" ve "N gün sonra" da 00:00.
- `moveWidget` ve `resizeWidget` bir birim adımlar ve çakışmayı kendileri `resolveCollisions` ile çözer; sınırda aynı dizi içeriği döner. Sağ kenarda büyüyen kutunun x'i sola kayar.
- `register` başarılıysa oturumu da açar. `AuthError.code`: `invalid-username | username-taken | weak-password | bad-credentials | storage`.
- `getApiKey` yoksa `null` döner. Yedek anahtarı `tuval:kutular:<userId>:yedek`.
- Yanıt şemasında `oneOf` da kullanılmaz, `anyOf` kullanılır.

## Arayüzün erişilebilir adları (testlerin bağlandığı sözleşme)
- Giriş: `textbox "Kullanıcı adı"`, etiketi "Parola" olan alan, sekme benzeri geçiş düğmeleri yerine `button "Hesabın yok mu? Oluştur"` / `button "Hesabın var mı? Giriş yap"`; gönder: `button "Giriş yap"` / `button "Hesap oluştur"`. Alan hatası `aria-describedby` ile bağlı, genel hata `role="alert"`.
- Üst şerit: kullanıcı adı, `button "Çıkış"`, motor düğmesi: adı "Yerel kurallar" ya da "Gemini 3.5 Flash-Lite" içerir; tıklanınca `dialog "Yapay zekâ ayarı"`: etiketi "Gemini API anahtarı" olan parola alanı, `button "Kaydet"`, `button "Anahtarı sil"`, `button "Kapat"`.
- Tuval: `region "Tuval"`. Her kutu `article`, adı kutunun başlığı, `data-widget-id`, `data-widget-type`. Önizleme `data-preview="true"` taşır ve içinde "Saklayayım mı?", `button "Evet, sakla"`, `button "Hayır"`.
- Söz satırı: `textbox "Ne istiyorsun?"`, `button "Gönder"`, (varsa) `button "Sesle söyle"`. İşlenirken `button "Vazgeç"`.
- Kutu: `button "<başlık> menüsü"` → `menu` içinde `menuitem`: İyileştir, Büyüt, Küçült, Geçmiş, Sil. Ok tuşları/Escape çalışır, kapanınca odak düğmeye döner. Sürükleme tutamağı `.kutu-tutamak` (kutunun üst şeridi), boyutlandırma `.react-resizable-handle`.
- İyileştir: söz satırında "<başlık> için" etiketi ve `button "Bağı kaldır"`; odak metin alanına gider.
- Silme: `alertdialog "Silinsin mi?"` içinde `button "Evet, sil"` ve `button "Vazgeç"`.
- Bildirim: `role="status"`, geri alınabiliyorsa `button "Geri al"`.
- Hata: söz satırının üstünde `role="alert"`, Türkçe mesaj; Gemini hatasında `button "Tekrar dene"` ve `button "Yerel kurallarla dene"`. Kullanıcının cümlesi kaybolmaz. `unsupported` ve `ambiguous` mesajı da burada, yeniden deneme düğmesi olmadan.
- Kutu içi: todo `checkbox "<madde>"`, `textbox "Yeni madde"` (Enter ekler), `button "<madde> maddesini sil"`; counter `button "Artır"`/`"Azalt"`; countdown hedefi yoksa etiketi "Tarih ve saat" olan alan, ilerleme `progressbar`; hava hatasında `button "Tekrar dene"`; note metni `textbox "Not metni"`.
- React giriş noktası `src/main.tsx`, kök bileşen `src/App.tsx` (`export function App()`).

## Sadeleştirme (kullanıcının arayüz kuralları; yukarıdakilerle çelişirse bu bölüm geçerli)
Sözcükler:
- "Yerel kurallar", model adı, "tarayıcıya yazılamadı" gibi iç ayrıntılar arayüzde geçmez. Üst şerit düğmesi: "Yapay zekâ kapalı" / "Yapay zekâ açık". Adı her zaman bunlardan biridir.
- `button "Yerel kurallarla dene"` → `button "Yapay zekâ olmadan dene"`.
- Ayar penceresi `dialog "Yapay zekâ"`: tek alan "Gemini API anahtarı", hata dışında açıklama paragrafı yok. Anahtarın nerede saklandığı, alanın yanındaki `button "Anahtar hakkında"` bilgi ipucunda (fare, odak ve dokunmayla açılır, Escape ile kapanır, `role="tooltip"`): "Yalnızca bu tarayıcıda saklanır ve Google'a gönderilir." Düğmeler: `button "Anahtarı kaydet"` (birincil), anahtar varken `button "Anahtarı sil"` (yokken hiç gösterilmez), `button "Kapat"`. Anahtar yokken `link "Ücretsiz anahtar al"` → https://aistudio.google.com/apikey (yeni sekme). "Kayıtlı anahtar var" yer tutucusu kalkar; durum zaten üst düğmede.
- Söz satırı düğmesi `button "Gönder"` kalır. Silme onayında yalnızca `alertdialog "Silinsin mi?"` ve kutunun başlığı; açıklama cümlesi yok.
- Geri al bildiriminde mesaj yalnızca olayı söyler. Kayıt hatası: "Değişiklik kaydedilemedi. Tarayıcının depolama alanı dolu ya da kapalı."
Çıkarılanlar:
- Giriş ekranındaki tanıtım cümlesi.
- Boş tuvaldeki ayrı ipucu satırı; yerine yer tutucu: boşken "Örneğin: Ankara'da hava", kutu varken "Ne istiyorsun?". Erişilebilir ad hep "Ne istiyorsun?".
- Todo'da "N madde kaldı / Liste boş / Hepsi tamam" satırı.
- Havada "hissedilen" ve başlıkta geçen şehrin tekrarı (başlık şehri içermiyorsa şehir bir kez gösterilir). Yeni hava kutusunun kural katmanındaki varsayılan başlığı şehrin adıdır.
- Saat kutusunda dilim farkı yalnızca fark varsa gösterilir ("3 saat geri").
- Bağlantıda başlık adresle aynıysa adres ikinci kez yazılmaz.
Çizgi ve renk:
- Kutunun kendi kenarlığı kalkar; yüzey rengi ayırır. İç içe kenarlık yok: todo maddeleri çizgiyle değil boşlukla ayrılır. Üst şeritteki dikey ayırıcı kalkar.
- Görünümde tek dolu birincil düğme: önizleme açıkken "Evet, sakla" doludur, söz satırındaki gönder düğmesi dolgusuz olur. Sayaçtaki Artır, Azalt ile aynı görünür.
- Çizgi grafikte noktalar karedir; tek nokta da görünür.
Davranış:
- Bağlantı kutusunun gövdesinin tamamı tıklanabilir. Uzun todo listesi: 8 maddeden fazlası `button "Tümünü göster"` ile açılır, işaretlenen madde kaybolmaz.
- Kaldırılan her şeyin CSS'i, prop'u ve yardımcı kodu da silinir.
- Alan hataları role=alert taşır; elle yazılan tarih Enter ya da odak ayrılınca kaydedilir.
- Yapıştırılan anahtar hemen kaydedilir; yazılmış anahtar pencere kapatılırken de kaydedilir.

## Son arayüz kararları (öncekilerin yerine geçer)
- Düğmelerde kenarlık yok, yazılar ince (400, vurgu 500). Pencereler sağ üstteki X ile kapanır, anahtar çöp kutusu simgesiyle silinir, düğme yalnızca "Kaydet" yazar.
- Gemini şemasında sınır değeri yok: gerçek API "too many states" hatasıyla reddetti. Sınırları `validateCommand` denetler. 5xx dışındaki retler `rejected` koduyla ayrı mesaj verir.

## Birden çok kutu (tek önizleme kuralının yerine geçer)
- `CanvasState.preview` yerine `previews: Preview[]`. Yeni `create` öncekileri silmez, yanlarına eklenir; yer `findFreeSlot` ile kayıtlı kutular ve bekleyen önizlemeler birlikte hesaplanarak bulunur. Aynı kutuya ikinci `update` aynı önizlemede birleşir.
- Her önizlemenin kendi "Evet, sakla" / "Hayır" düğmesi var ve yalnızca kendisini etkiler. İki ya da daha çok önizleme varken söz satırının üstünde `button "Hepsini sakla"` ve `button "Hiçbirini saklama"` çıkar.
- "onizleme" takma adı kalkar; önizleme bağlamda kendi kimliğiyle yer alır. Seçili kutu: kullanıcının bağladığı, yoksa son önizleme. Yeni bir kutu isteği seçimden etkilenmez (create kalır).
- Bir cümleden birden çok eylem çıkabilir. `interpretWithGemini(...)`: `Promise<Command[]>` (1–8). Yanıt şeması `{ commands: Command[] }`; tek çıplak komut da kabul edilir. Her komut `validateCommand`'dan geçer; biri bozuksa hepsi `invalid-output`.
- `interpretAllWithRules(text, ctx): Command[]` (rules.ts): cümle " ve ", ",", ";", " bir de " ile bölününce her parça tek başına `create` veriyorsa hepsi; değilse `[interpretWithRules(text, ctx)]`. "liste: süt, ekmek", "Pzt 3, Sal 5", "Not al: a ve b" bölünmez.
- Birden çok komut sırayla uygulanır. En çok bir silme onayı açılır (ilk silme).
- Sistem talimatı yanıt biçimini her eylem ve tür için kısa JSON örneğiyle de anlatır. API şemayı reddederse (`rejected`, 400) istek bir kez `schema` alanı olmadan (yalnız mimeType) yinelenir; sonuç yine doğrulanır. İkinci ret `rejected` verir. İkisi aynı zaman aşımını ve iptali paylaşır.
- 520–719px arasında kutular iki sütun, 520px altında tek sütun.

## Kenarlık yok

- Hiçbir öğede kenarlık ya da odak halkası yok; tıklayınca da çıkmaz. Ayrım zemin tonu ve hafif nötr gölgeyle yapılır.
- Etkileşim: hover'da zemin ya da gölge değişir, basılı düğme `scale(0.96)`, söz satırı odakta yükselir. Boyut ve konum canlandırılmaz.
- Klavye odağı dolguyla belli olur (düğme mürekkep rengine döner); yüksek kontrast modu için saydam `outline` durur.
- Önizleme sarı onay şeridi ve gölgeyle ayrılır; hatalı alan ve hata kutusu açık kırmızı zeminlidir.
