# DiceRoller

DiceRoller, masaüstü rol yapma oyunları (TTRPG) için tarayıcıda çalışan bir 3B zar atma uygulamasıdır.

- d4, d6, d8, d10, d12, d20 ve d100 zarlarını aynı atışta birleştir.
- Her tıklamada havuza bir zar ekle. Her türden en fazla 8 zar seçebilirsin. Masa bir d20 ile açılır. İkinci bir d20 ekleyerek 2d20 atabilirsin.
- Zarların görünümünü seç ve ekrandaki 3B atış animasyonunu izle.

Uygulama Vite, JavaScript ve Three.js ile geliştirilmiştir. Atışlar tarayıcıda hesaplanır. Görünüm tercihi ve son 12 atış tarayıcıda saklanır. Uygulama veritabanı kullanmaz.

## Yerel geliştirme

```sh
npm install
npm run dev
npm test
npm run build
```

Üretim dosyaları `dist/` klasörüne yazılır.

## Dağıtım

Üretim uygulamasını Docker Compose ile başlat. VPS’deki Caddy, uygulama servisine yönlendirme yapar ve HTTPS bağlantısını yönetir.

```sh
docker compose up -d --build
```
