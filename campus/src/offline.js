let registration;
export function register() {
  registration =
    import.meta.env.PROD &&
    navigator.serviceWorker
      ?.register("./sw.js")
      .then(() => navigator.serviceWorker.ready)
      .catch(() => null);
}
export async function offline(body) {
  body.insertAdjacentHTML(
    "beforeend",
    '<h3>Offline workspace</h3><p>Save this version with models, samples and English OCR. Browser storage can be cleared or evicted. Check again after updates.</p><button class="quiet" disabled id="download">Checking availability…</button>',
  );
  const button = body.querySelector("#download");
  const reg = await registration;
  if (!reg?.active) {
    button.textContent = "Use the production build on localhost or HTTPS.";
    return;
  }
  function request(action) {
    const port = new MessageChannel();
    button.disabled = true;
    port.port1.onmessage = ({ data }) => {
      button.textContent = data;
      if (!data.startsWith("Saving")) {
        button.disabled = data === "Ready offline";
        port.port1.close();
      }
    };
    reg.active.postMessage(action, [port.port2]);
  }
  button.onclick = () => request("save");
  request("status");
}
