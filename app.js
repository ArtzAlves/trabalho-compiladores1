// Consulta o backend. O nginx repassa /api/* para o serviço "backend" do Docker Compose.
(async function () {
  const titulo = document.getElementById("mensagem");
  const eco = document.getElementById("eco");
  const selo = document.getElementById("selo-backend");

  try {
    const resposta = await fetch("/api/ola");
    if (!resposta.ok) throw new Error("HTTP " + resposta.status);
    const dados = await resposta.json();

    titulo.textContent = dados.mensagem;
    eco.textContent = dados.mensagem;
    selo.textContent = "respondendo (v" + dados.versao + ")";
    selo.classList.add("ok");
  } catch (erro) {
    titulo.textContent = "backend indisponível";
    selo.textContent = "falhou: " + erro.message;
    selo.classList.add("erro");
  }
})();
