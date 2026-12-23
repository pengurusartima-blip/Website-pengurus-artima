const btnSapa = document.getElementById("btn-sapa");
const pesanSapa = document.getElementById("pesan-sapa");

btnSapa.addEventListener("click", () => {
  const waktu = new Date().toLocaleTimeString("id-ID");
  pesanSapa.textContent = `Halo! Terhubung pada pukul ${waktu}.`;
});
