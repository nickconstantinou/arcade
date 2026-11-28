const atlasHome = "/find/";
const links = [
  ["manifest", "manifest"],
  ["apple-touch-icon", "icon"],
];

export function selectInstallTarget(game) {
  const directory = game ? new URL(game.url, location.href).pathname : "/";
  const stem = directory === "/" ? "arcade" : directory === atlasHome ? "atlas" : "app";
  const paths = {
    manifest: directory + (directory === "/" ? "arcade.webmanifest" : "app.webmanifest"),
    icon: directory + stem + "-192.png",
  };
  for (const [rel, path] of links) {
    let link = document.head.querySelector(`link[rel="${rel}"]`);
    if (!link) {
      link = document.createElement("link");
      link.rel = rel;
      link.href = paths[path];
      document.head.append(link);
    } else if (link.getAttribute("href") !== paths[path]) {
      link.href = paths[path];
    }
  }
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/hidden-atlas-worker.js").catch(error => {
    console.warn("Arcade offline setup could not start.", error);
  });
}
