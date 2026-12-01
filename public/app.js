const LABELS = { preparing: "en préparation", shipped: "expédiée", delivered: "livrée", cancelled: "annulée" };

const $ = (selector) => document.querySelector(selector);
const getJson = (url) => fetch(url).then((res) => res.json());

let users = [];
let products = [];
const orders = new Map();

function log(text) {
  $("#log").insertAdjacentHTML("afterbegin", `<li>${new Date().toLocaleTimeString()} ${text}</li>`);
}

function renderProducts() {
  $("#products").innerHTML = products.map((p) => `<li>${p.name} : ${p.stock} en stock</li>`).join("");
}

function actionButton(order, status, label, enabled) {
  return `<button data-id="${order.id}" data-status="${status}" ${enabled ? "" : "disabled"}>${label}</button>`;
}

function renderOrders() {
  $("#orders").innerHTML = [...orders.values()]
    .sort((a, b) => b.id - a.id)
    .map(
      (order) => `<tr>
        <td>${order.id}</td>
        <td>${users.find((u) => u.id === order.userId)?.name}</td>
        <td>${products.find((p) => p.id === order.productId)?.name}</td>
        <td>${order.quantity}</td>
        <td>${LABELS[order.status]}</td>
        <td>
          ${actionButton(order, "shipped", "Expédier", order.status === "preparing")}
          ${actionButton(order, "delivered", "Livrer", order.status === "shipped")}
          ${actionButton(order, "cancelled", "Annuler", order.status === "preparing")}
          <a href="suivi.html?id=${order.id}" target="_blank">Suivre</a>
        </td>
      </tr>`,
    )
    .join("");
}

$("#orders").addEventListener("click", async (e) => {
  const { id, status } = e.target.dataset;
  if (!status) return;
  const res = await fetch(`/api/orders/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
  if (!res.ok) alert((await res.json()).error);
});

$("#order-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = new FormData(e.target);
  const res = await fetch("/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      userId: Number(form.get("userId")),
      productId: Number(form.get("productId")),
      quantity: Number(form.get("quantity")),
    }),
  });
  $("#error").textContent = res.ok ? "" : (await res.json()).error;
});

function listen() {
  const source = new EventSource("/api/events");
  source.onopen = () => ($("#connection").textContent = "connecté");
  source.onerror = () => ($("#connection").textContent = "coupure, reconnexion…");

  for (const name of ["order-created", "order-status-changed", "order-cancelled"]) {
    source.addEventListener(name, (e) => {
      const { order } = JSON.parse(e.data);
      orders.set(order.id, order);
      renderOrders();
      log(`${name} : commande ${order.id} ${LABELS[order.status]}`);
    });
  }

  source.addEventListener("stock-updated", (e) => {
    const { product, delta } = JSON.parse(e.data);
    products = products.map((p) => (p.id === product.id ? product : p));
    renderProducts();
    log(`stock-updated : ${product.name} ${delta > 0 ? "+" : ""}${delta}`);
  });

  window.addEventListener("pagehide", () => source.close());
}

async function init() {
  [users, products] = await Promise.all([getJson("/api/users"), getJson("/api/products")]);
  for (const order of await getJson("/api/orders")) orders.set(order.id, order);

  $("#user-select").innerHTML = users.map((u) => `<option value="${u.id}">${u.name}</option>`).join("");
  $("#product-select").innerHTML = products.map((p) => `<option value="${p.id}">${p.name}</option>`).join("");
  renderProducts();
  renderOrders();
  listen();
}

init();
