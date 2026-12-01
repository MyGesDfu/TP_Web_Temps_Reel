const LABELS = { preparing: "en préparation", shipped: "expédiée", delivered: "livrée", cancelled: "annulée" };

const $ = (selector) => document.querySelector(selector);
const id = new URLSearchParams(location.search).get("id");

$("#title").textContent = `Suivi de la commande n°${id}`;

const source = new EventSource(`/api/orders/${id}/events`);

function update(order) {
  $("#status").textContent = LABELS[order.status];
  $("#history").insertAdjacentHTML("afterbegin", `<li>${new Date().toLocaleTimeString()} ${LABELS[order.status]}</li>`);

  if (order.status === "delivered" || order.status === "cancelled") {
    source.close();
    $("#connection").textContent = "terminé";
  }
}

source.onopen = () => ($("#connection").textContent = "connecté");
source.onerror = () => {
  $("#connection").textContent =
    source.readyState === EventSource.CLOSED ? "fermé (commande introuvable ?)" : "coupure, reconnexion…";
};

source.addEventListener("order-state", async (e) => {
  const { order } = JSON.parse(e.data);
  update(order);
  const product = await fetch(`/api/products/${order.productId}`).then((res) => res.json());
  $("#details").textContent = `${order.quantity} × ${product.name}, commandée le ${new Date(order.createdAt).toLocaleString()}`;
});

for (const name of ["order-status-changed", "order-cancelled"]) {
  source.addEventListener(name, (e) => update(JSON.parse(e.data).order));
}

window.addEventListener("pagehide", () => source.close());
