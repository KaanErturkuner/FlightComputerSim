# Uçuş Bilgisayarı

E6B tipi uçuş bilgisayarının telefonda çalışan hâli (Expo / React Native).

- **Alet**: hesap ve rüzgâr yüzü; tek parmakla çevir/kaydır, iki parmakla yakınlaştır, dokunarak rüzgâr işareti koy.
- **Hesapla**: CDMVT, T-D-DC-T, rüzgâr, seyir, TAS/irtifa, birimler.
- **Öğren**: alet üzerinde adım adım dersler, rastgele sorular, aralıklı tekrar.
- **Sor**: Claude. Kullanıcı kendi API anahtarını girer; anahtar cihazın Keychain'inde durur, repoya ya da pakete konmaz.

`src/math.ts` bütün hesapları, `src/lessons.ts` dersleri içerir; ikisi de `npm test` ile sınanır.

```sh
npm install && npm test && npm run typecheck
npx expo start
npx eas-cli build -p ios --auto-submit   # TestFlight
```

Eğitim amaçlıdır; uçuş planlamasında onaylı kaynaklarla doğrula.

Web sürümü her push’ta `.github/workflows/pages.yml` ile GitHub Pages’e yayımlanır.
