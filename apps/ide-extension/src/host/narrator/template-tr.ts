// Turkish phrases and persona lines of the template narrator. Turkish counts
// take no plural suffix: "3 dosya", "2 adım". Pure, no Node imports.
import type { TemplatePhrases } from "./template-phrases";
const unit = (workflow: boolean): string => (workflow ? "workflow adımı" : "prompt");
export const TR: TemplatePhrases = {
  hook: [
    ({ workflow }) => (workflow ? "İşte bir Kiro workflow'unun kurdukları." : "İşte Kiro ile birlikte kurduklarınız."),
    ({ workflow, count }) => (workflow ? `Bir Kiro workflow'u bu iş için ${count} adım attı.` : `Buraya varmak Kiro ile ${count} prompt sürdü.`),
    ({ workflow }) => (workflow ? "Bu, baştan sona bir Kiro workflow koşusu." : "Bu, tek bir Kiro oturumunun hikâyesi."),
    ({ files }) => (files > 0 ? `${files} dosyada neler değiştiğini izle.` : "Bu işin nasıl geliştiğini izle."),
  ],
  work: [
    ({ workflow, count, files }) => `${count} ${unit(workflow)}, ${files} dosyayı değiştirdi.`,
    ({ workflow, count, files }) => `${count} ${unit(workflow)} boyunca Kiro ${files} dosyaya dokundu.`,
    ({ workflow, count, files }) =>
      `${workflow ? "Adım adım" : "Prompt prompt"}, ${count} ${unit(workflow)} ${files} dosyayı yeniden şekillendirdi.`,
  ],
  code: [
    (words) => `Asıl an, ${words} dosyasında.`,
    (words) => `Şimdi ${words} dosyasına yakından bak.`,
    (words) => `İşin kalbi ${words} dosyasında atıyor.`,
  ],
  result: [
    (added, removed) => `${added} satır eklendi, ${removed} satır silindi.`,
    (added, removed) => `Hesap şöyle: ${added} satır geldi, ${removed} satır gitti.`,
    (added, removed) => `Sonuçta ${added} yeni satır, ${removed} silinen satır.`,
  ],
  failed: (runs) => `${runs} test çalıştırması başarısız oldu.`,
  passed: "Testler geçti.",
  personas: {
    "crypt-keeper": {
      openers: ["Yaklaşın, lanetli küçük bir hikâye var.", "Bugün mahzenden bir şey sürünerek çıktı.", "Cesaretin varsa bu karanlık hikâyeyi dinle."],
      closers: ["Mahzen şimdilik sessiz.", "Çıkarken örümcek ağlarına dikkat et.", "Testler izin verirse iyi uykular."],
    },
    "mad-scientist": {
      openers: ["Laboratuvara!", "Laboratuvardan taze bir deney.", "Makineler uğuldadı ve plan şekillendi."],
      closers: ["Yaşıyor!", "Masadan bir yaratık daha kalktı.", "Laboratuvarın ışıkları onayla titriyor."],
    },
    ghost: {
      openers: ["Belgelerin arasında yumuşak bir fısıltı dolaşıyor.", "Çok uzun zaman önce, tam bu depoda.", "Sayfalar yazılanları hatırlıyor."],
      closers: ["Bu sözler bir süre dosyalarda dolaşacak.", "Depo hatırlıyor.", "Ve mürekkep, bir hayalet gibi sessizce kuruyor."],
    },
  },
};
