/* Brücke zur Android-App (android/). Im Browser ist Native gleich null.
 * Aufrufe von Android zurück in die Seite laufen über App.native(ereignis, wert). */
(function (root) {
  "use strict";
  const B = root.BehaltAndroid;
  root.Native = !B ? null : {
    speak: (text, lang) => B.speak(text, lang),
    hush: () => B.hush(),
    copy: (text) => B.copy(text),
    save: (name, text) => B.save(name, text),
    shareText: (text) => B.shareText(text),
    shareFile: (name, text) => B.shareFile(name, text),
    takeShared: () => B.takeShared(),
    reminder: () => JSON.parse(B.reminder()),              // {an: true, zeit: "18:00"}
    setReminder: (on, time) => B.setReminder(on, time),
    plan: (days) => B.plan(JSON.stringify(days)),          // {"2026-12-28": 14, …}
  };
})(self);
