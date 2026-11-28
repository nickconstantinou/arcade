const appLinks = [
  ["manifest", "/find/app.webmanifest"],
  ["apple-touch-icon", "/find/atlas-192.png"],
];
let registration;

export function showAtlasInstall(visible) {
  for (const [rel, href] of appLinks) {
    const link = document.head.querySelector(`link[rel="${rel}"][href="${href}"]`);
    if (visible && !link) {
      const element = document.createElement("link");
      element.rel = rel;
      element.href = href;
      document.head.append(element);
    }
    if (!visible) link?.remove();
  }
  if (visible && "serviceWorker" in navigator && !registration) {
    registration = navigator.serviceWorker.register("/hidden-atlas-worker.js").catch(error => {
      console.warn("The Hidden Atlas offline setup could not start.", error);
      registration = undefined;
    });
  }
}
