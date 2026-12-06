
import { auth, db } from "./firebase.js";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  collection,
  addDoc,
  getDocs,
  deleteDoc,
  doc,
  updateDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";


/* =========================================================
   CONFIGURAÇÕES E FUNÇÕES GERAIS
========================================================= */

const $ = id => document.getElementById(id);

// Adiciona eventos somente quando o elemento existe.
// Isso evita que um ID ausente interrompa todo o script.
function listen(id, event, callback) {
  const element = $(id);
  if (element) {
    element.addEventListener(event, callback);
  }
}

const money = value =>
  Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });

const numberBR = value =>
  Number(value).toLocaleString("pt-BR", {
    maximumFractionDigits: 2
  });

const dateBR = value => {
  if (!value) return "—";

  const [year, month, day] = value.split("-").map(Number);

  return new Date(year, month - 1, day).toLocaleDateString("pt-BR");
};

const todayISO = () => {
  const date = new Date();

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
};

const safe = value =>
  String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

let currentUser = null;
let modeRegister = false;
let loans = [];
let lastCalculation = null;

const loanCollection = () =>
  collection(db, "usuarios", currentUser.uid, "emprestimos");


/* =========================================================
   AUTENTICAÇÃO
========================================================= */

function authError(message) {
  if ($("authError")) {
    $("authError").textContent = message;
  }
}

function toggleAuth() {
  modeRegister = !modeRegister;

  $("authForm").reset();
  authError("");

  $("nameGroup").hidden = !modeRegister;
  $("authName").required = modeRegister;

  $("authTitle").textContent = modeRegister
    ? "Crie sua conta"
    : "Bem-vindo de volta";

  $("authDescription").textContent = modeRegister
    ? "Preencha os dados para começar."
    : "Entre na sua conta para continuar.";

  $("authSubmit").textContent = modeRegister
    ? "Criar conta"
    : "Entrar";

  $("authSwitchText").textContent = modeRegister
    ? "Já possui uma conta?"
    : "Ainda não tem uma conta?";

  $("toggleAuth").textContent = modeRegister
    ? "Fazer login"
    : "Criar conta";

  $("forgotPassword").hidden = modeRegister;

  $("authPassword").autocomplete = modeRegister
    ? "new-password"
    : "current-password";
}

listen("toggleAuth", "click", toggleAuth);


listen("authForm", "submit", async event => {
  event.preventDefault();

  authError("");

  const button = $("authSubmit");
  button.disabled = true;

  const originalText = modeRegister
    ? "Criar conta"
    : "Entrar";

  button.textContent = "Aguarde...";

  try {
    const email = $("authEmail").value.trim();
    const password = $("authPassword").value;

    if (modeRegister) {
      const name = $("authName").value.trim();

      if (!name) {
        throw new Error("Informe seu nome.");
      }

      const credential = await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );

      await updateProfile(credential.user, {
        displayName: name
      });

    } else {
      await signInWithEmailAndPassword(
        auth,
        email,
        password
      );
    }

  } catch (error) {
    const messages = {
      "auth/email-already-in-use":
        "Este e-mail já possui uma conta.",

      "auth/invalid-email":
        "Digite um e-mail válido.",

      "auth/weak-password":
        "A senha precisa ter pelo menos 6 caracteres.",

      "auth/invalid-credential":
        "E-mail ou senha incorretos.",

      "auth/too-many-requests":
        "Muitas tentativas. Tente novamente mais tarde.",

      "auth/network-request-failed":
        "Verifique sua conexão com a internet."
    };

    authError(
      messages[error.code] ||
      error.message ||
      "Não foi possível entrar."
    );

  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
});


listen("forgotPassword", "click", async () => {
  const email = $("authEmail").value.trim();

  authError("");

  if (!email) {
    authError("Digite seu e-mail para receber as instruções.");
    $("authEmail").focus();
    return;
  }

  try {
    await sendPasswordResetEmail(auth, email);

    authError(
      "Se o e-mail estiver cadastrado, você receberá as instruções de recuperação."
    );

  } catch (error) {
    authError(
      error.code === "auth/invalid-email"
        ? "Digite um e-mail válido."
        : "Não foi possível enviar o e-mail."
    );
  }
});


listen("btnSair", "click", async () => {
  try {
    await signOut(auth);
  } catch (error) {
    console.error(error);
    alert("Não foi possível sair da conta.");
  }
});


/* =========================================================
   NAVEGAÇÃO
========================================================= */

const titles = {
  dashboard: "Início",
  calculator: "Calculadora",
  loans: "Empréstimos"
};

function go(page) {
  document.querySelectorAll(".page").forEach(element => {
    element.classList.toggle(
      "active",
      element.id === `page-${page}`
    );
  });

  document.querySelectorAll(".nav-item[data-page]").forEach(element => {
    element.classList.toggle(
      "active",
      element.dataset.page === page
    );
  });

  if ($("topbarTitle")) {
    $("topbarTitle").textContent =
      titles[page] || "Wanderson Financeiro";
  }

  $("sidebar")?.classList.remove("open");

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}


document.querySelectorAll("[data-page]").forEach(element => {
  element.addEventListener("click", () => {
    go(element.dataset.page);
  });
});

document.querySelectorAll("[data-go]").forEach(element => {
  element.addEventListener("click", () => {
    go(element.dataset.go);
  });
});

listen("mobileMenu", "click", () => {
  $("sidebar")?.classList.toggle("open");
});

if ($("todayLabel")) {
  $("todayLabel").textContent = new Date().toLocaleDateString(
    "pt-BR",
    {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric"
    }
  );
}


/* =========================================================
   CÁLCULOS FINANCEIROS
========================================================= */

// Calcula prestações pelo sistema Price.
function calculatePrice(principal, ratePercent, count) {
  const rate = ratePercent / 100;

  if (rate === 0) {
    const installment = principal / count;

    return {
      installment,
      total: installment * count,
      interest: 0
    };
  }

  const installment =
    principal * rate /
    (1 - Math.pow(1 + rate, -count));

  const total = installment * count;

  if (
    !Number.isFinite(installment) ||
    installment <= 0 ||
    !Number.isFinite(total)
  ) {
    throw new Error("Não foi possível realizar esse cálculo.");
  }

  return {
    installment,
    total,
    interest: total - principal
  };
}


// Calcula Price ou juros simples para o cadastro manual.
function calculateLoan(principal, ratePercent, count, method) {
  const rate = ratePercent / 100;

  let installment;
  let total;

  if (method === "simple") {
    total = principal * (1 + rate * count);
    installment = total / count;

  } else {
    const result = calculatePrice(
      principal,
      ratePercent,
      count
    );

    installment = result.installment;
    total = result.total;
  }

  if (
    !Number.isFinite(installment) ||
    installment <= 0 ||
    !Number.isFinite(total)
  ) {
    throw new Error("Confira os valores informados.");
  }

  return {
    installment,
    total,
    interest: total - principal
  };
}


// Descobre o valor financiado.
function solvePrincipal(installment, ratePercent, count) {
  const rate = ratePercent / 100;

  if (rate === 0) {
    return installment * count;
  }

  return installment *
    (1 - Math.pow(1 + rate, -count)) /
    rate;
}


// Descobre a prestação.
function solveInstallment(principal, ratePercent, count) {
  return calculatePrice(
    principal,
    ratePercent,
    count
  ).installment;
}


// Descobre a quantidade de meses.
function solveMonths(principal, installment, ratePercent) {
  const rate = ratePercent / 100;

  if (rate === 0) {
    return principal / installment;
  }

  const ratio = principal * rate / installment;

  if (ratio >= 1 || ratio <= 0) {
    throw new Error(
      "A prestação precisa ser maior que os juros do período."
    );
  }

  return -Math.log(1 - ratio) / Math.log(1 + rate);
}


// Descobre a taxa mensal por aproximação numérica.
function solveRate(principal, installment, count) {
  const minimumInstallment = principal / count;

  if (installment < minimumInstallment - 0.000001) {
    throw new Error(
      "A prestação é muito baixa para esse valor e prazo."
    );
  }

  if (Math.abs(installment - minimumInstallment) < 0.000001) {
    return 0;
  }

  let low = 0;
  let high = 1;

  const paymentAtRate = rate => {
    if (rate === 0) {
      return principal / count;
    }

    return principal * rate /
      (1 - Math.pow(1 + rate, -count));
  };

  while (
    paymentAtRate(high) < installment &&
    high < 1000
  ) {
    high *= 2;
  }

  if (paymentAtRate(high) < installment) {
    throw new Error("Não foi possível encontrar essa taxa.");
  }

  for (let i = 0; i < 120; i++) {
    const middle = (low + high) / 2;

    if (paymentAtRate(middle) < installment) {
      low = middle;
    } else {
      high = middle;
    }
  }

  return ((low + high) / 2) * 100;
}


/* =========================================================
   CALCULADORA PRICE — QUATRO CAMPOS
========================================================= */

function updateCalc() {
  const fields = {
    months: $("meses"),
    rate: $("taxa"),
    installment: $("prestacao"),
    principal: $("valor")
  };

  // Invalida o cálculo anterior antes de calcular novamente.
  lastCalculation = null;

  const values = {};

  Object.entries(fields).forEach(([key, input]) => {
    values[key] = input.value.trim() === ""
      ? null
      : Number(input.value);
  });

  $("calcResult").hidden = true;
  $("calcError").textContent = "";

  if ($("calculatedLoanMessage")) {
    $("calculatedLoanMessage").textContent = "";
  }

  const filled = Object.entries(values)
    .filter(([, value]) => value !== null);

  if (filled.length < 3) {
    $("calcError").textContent =
      "Preencha três campos para calcular o quarto.";

    return;
  }

  for (const [key, value] of filled) {
    if (!Number.isFinite(value) || value < 0) {
      $("calcError").textContent =
        "Informe apenas valores válidos e positivos.";

      return;
    }

    if (
      (key === "months" ||
       key === "principal" ||
       key === "installment") &&
      value === 0
    ) {
      $("calcError").textContent =
        "Prazo, prestação e valor financiado precisam ser maiores que zero.";

      return;
    }
  }

  if (
    values.months !== null &&
    (!Number.isInteger(values.months) || values.months > 6000)
  ) {
    $("calcError").textContent =
      "Informe uma quantidade inteira de meses, de 1 a 6.000.";

    return;
  }

  if (values.rate !== null && values.rate > 10000) {
    $("calcError").textContent =
      "Confira a taxa de juros informada.";

    return;
  }

  try {
    let { principal, rate, months, installment } = values;

    const missing = Object.keys(values).find(
      key => values[key] === null
    );

    if (missing === "principal") {
      principal = solvePrincipal(
        installment,
        rate,
        months
      );

      fields.principal.value = principal.toFixed(2);
    }

    if (missing === "installment") {
      installment = solveInstallment(
        principal,
        rate,
        months
      );

      fields.installment.value = installment.toFixed(2);
    }

    if (missing === "months") {
      const exactMonths = solveMonths(
        principal,
        installment,
        rate
      );

      months = Math.round(exactMonths);

      if (
        !Number.isFinite(months) ||
        months < 1 ||
        months > 6000
      ) {
        throw new Error(
          "O prazo calculado está fora do limite permitido."
        );
      }

      fields.months.value = months;

      installment = solveInstallment(
        principal,
        rate,
        months
      );

      fields.installment.value = installment.toFixed(2);
    }

    if (missing === "rate") {
      rate = solveRate(
        principal,
        installment,
        months
      );

      fields.rate.value = rate.toFixed(6);
    }

    // Quando os quatro campos são informados,
    // verifica se os valores são compatíveis.
    if (!missing) {
      const expected = solveInstallment(
        principal,
        rate,
        months
      );

      if (Math.abs(expected - installment) > 0.02) {
        throw new Error(
          "Os quatro valores não são compatíveis com a Tabela Price. Confira os dados."
        );
      }
    }

    const result = calculatePrice(
      principal,
      rate,
      months
    );

    lastCalculation = {
      principal,
      rate,
      months,
      installment: result.installment,
      total: result.total,
      interest: result.interest,
      method: "price"
    };

    $("calcInstallment").textContent = money(result.installment);
    $("calcTotal").textContent = money(result.total);
    $("calcInterest").textContent = money(result.interest);
    $("calcMethodLabel").textContent = "Tabela Price";

    $("calcResult").hidden = false;

  } catch (error) {
    $("calcError").textContent =
      error.message || "Não foi possível realizar o cálculo.";
  }
}


// Botão calcular.
listen("btnCalculate", "click", updateCalc);


// Permite calcular também pressionando Enter nos campos.
["meses", "taxa", "prestacao", "valor"].forEach(id => {
  listen(id, "keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      updateCalc();
    }
  });
});


// Se algum valor mudar, o resultado anterior deixa de ser válido.
["meses", "taxa", "prestacao", "valor"].forEach(id => {
  listen(id, "input", () => {
    lastCalculation = null;

    if ($("calcResult")) {
      $("calcResult").hidden = true;
    }

    if ($("calcError")) {
      $("calcError").textContent = "";
    }
  });
});


// Limpar calculadora.
listen("btnClearCalc", "click", () => {
  ["meses", "taxa", "prestacao", "valor"].forEach(id => {
    if ($(id)) $(id).value = "";
  });

  lastCalculation = null;

  if ($("calcResult")) $("calcResult").hidden = true;
  if ($("calcError")) $("calcError").textContent = "";

  if ($("calcLoanPerson")) $("calcLoanPerson").value = "";
  if ($("calcLoanFirstDue")) $("calcLoanFirstDue").value = todayISO();

  if ($("calculatedLoanMessage")) {
    $("calculatedLoanMessage").textContent = "";
  }

  if ($("btnRegisterCalculatedLoan")) {
    $("btnRegisterCalculatedLoan").disabled = false;
    $("btnRegisterCalculatedLoan").textContent =
      "Cadastrar como empréstimo";
  }
});


/* =========================================================
   DATAS E PARCELAS
========================================================= */

function addMonths(dateISO, offset) {
  const [year, month, day] = dateISO.split("-").map(Number);

  const first = new Date(
    year,
    month - 1 + offset,
    1
  );

  const lastDay = new Date(
    first.getFullYear(),
    first.getMonth() + 1,
    0
  ).getDate();

  const finalDay = Math.min(day, lastDay);

  return [
    first.getFullYear(),
    String(first.getMonth() + 1).padStart(2, "0"),
    String(finalDay).padStart(2, "0")
  ].join("-");
}


function makeInstallments(count, firstDue, amount) {
  const rows = [];
  const rounded = Number(amount.toFixed(2));

  let accumulated = 0;

  for (let i = 1; i <= count; i++) {
    const value = i === count
      ? Number((amount * count - accumulated).toFixed(2))
      : rounded;

    accumulated += value;

    rows.push({
      number: i,
      dueDate: addMonths(firstDue, i - 1),
      amount: value,
      paid: false,
      paidAt: null
    });
  }

  return rows;
}


/* =========================================================
   FIRESTORE — EMPRÉSTIMOS
========================================================= */

async function loadLoans() {
  if (!currentUser) {
    loans = [];
    renderAll();
    return;
  }

  const snapshot = await getDocs(loanCollection());

  loans = snapshot.docs
    .map(document => ({
      id: document.id,
      ...document.data()
    }))
    .sort((a, b) =>
      (b.createdAt?.seconds || 0) -
      (a.createdAt?.seconds || 0)
    );

  renderAll();
}


async function saveLoan(data) {
  if (!currentUser) {
    throw new Error("Você precisa estar conectado para salvar.");
  }

  return addDoc(loanCollection(), {
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
}


/* =========================================================
   CADASTRAR EMPRÉSTIMO PELA CALCULADORA
========================================================= */

if ($("calcLoanFirstDue")) {
  $("calcLoanFirstDue").value = todayISO();
}

listen("btnRegisterCalculatedLoan", "click", async () => {
  const button = $("btnRegisterCalculatedLoan");
  const message = $("calculatedLoanMessage");

  if (message) message.textContent = "";

  if (!currentUser) {
    if (message) {
      message.textContent = "Entre na sua conta para cadastrar.";
    }
    return;
  }

  if (!lastCalculation) {
    if (message) {
      message.textContent = "Faça um cálculo primeiro.";
    }
    return;
  }

  const person = $("calcLoanPerson")?.value.trim() || "";
  const firstDue = $("calcLoanFirstDue")?.value || "";

  if (!person || person.length > 100) {
    if (message) {
      message.textContent = "Informe o nome da pessoa.";
    }

    $("calcLoanPerson")?.focus();
    return;
  }

  if (!firstDue) {
    if (message) {
      message.textContent = "Informe a data do primeiro vencimento.";
    }

    $("calcLoanFirstDue")?.focus();
    return;
  }

  const calculation = { ...lastCalculation };

  if (calculation.months > 600) {
    if (message) {
      message.textContent =
        "Para cadastrar um empréstimo, o limite é de 600 parcelas.";
    }
    return;
  }

  button.disabled = true;
  button.textContent = "Cadastrando...";

  try {
    const installments = makeInstallments(
      calculation.months,
      firstDue,
      calculation.installment
    );

    await saveLoan({
      person,
      principal: calculation.principal,
      rate: calculation.rate,
      count: calculation.months,
      firstDue,
      method: "price",
      installment: calculation.installment,
      total: calculation.total,
      interest: calculation.interest,
      notes: "",
      installments,
      status: "active"
    });

    await loadLoans();

    if (message) {
      message.textContent = "Empréstimo cadastrado com sucesso!";
    }

    go("loans");

  } catch (error) {
    console.error("Erro ao cadastrar empréstimo:", error);

    if (message) {
      message.textContent =
        "Não foi possível cadastrar o empréstimo. Confira sua conexão.";
    }

  } finally {
    button.disabled = false;
    button.textContent = "Cadastrar como empréstimo";
  }
});


/* =========================================================
   IMPRESSÃO DO RESUMO DA CALCULADORA
========================================================= */


function fillPrintSummary(data, person) {
  $("print-title").textContent =
    `Resumo do empréstimo — ${person}`;

  $("print-person").textContent = person;

  $("print-principal").textContent =
    money(data.principal);

  $("print-count").textContent =
    `${data.months ?? data.count} parcelas`;

  $("print-installment").textContent =
    money(data.installment);

  $("print-date").textContent =
    `Emitido em ${dateBR(todayISO())}`;

  window.print();
}



listen("btnPrintCalculation", "click", () => {
  if (!lastCalculation) {
    if ($("calcError")) {
      $("calcError").textContent =
        "Faça um cálculo antes de imprimir.";
    }
    return;
  }

  const person =
    $("calcLoanPerson")?.value.trim() || "Não informado";

  fillPrintSummary(lastCalculation, person);
});


/* =========================================================
   PRÉVIA DO CADASTRO MANUAL
========================================================= */

function previewLoan() {
  const principal = Number($("loanPrincipal").value);
  const rate = Number($("loanRate").value);
  const count = Number($("loanCount").value);
  const method = $("loanMethod").value;

  const valid =
    principal > 0 &&
    rate >= 0 &&
    Number.isFinite(rate) &&
    Number.isInteger(count) &&
    count > 0 &&
    count <= 600;

  if (!valid) {
    $("loanPreview").hidden = true;
    return;
  }

  try {
    const result = calculateLoan(
      principal,
      rate,
      count,
      method
    );

    $("loanPreviewInstallment").textContent =
      money(result.installment);

    $("loanPreviewTotal").textContent =
      `Total previsto: ${money(result.total)} · Juros: ${money(result.interest)}`;

    $("loanPreview").hidden = false;

  } catch {
    $("loanPreview").hidden = true;
  }
}


["loanPrincipal", "loanRate", "loanCount", "loanMethod"].forEach(id => {
  listen(id, "input", previewLoan);
  listen(id, "change", previewLoan);
});

if ($("loanFirstDue")) {
  $("loanFirstDue").value = todayISO();
}


/* =========================================================
   CADASTRO MANUAL DE EMPRÉSTIMOS
========================================================= */

listen("loanForm", "submit", async event => {
  event.preventDefault();

  $("loanError").textContent = "";

  const person = $("loanPerson").value.trim();
  const principal = Number($("loanPrincipal").value);
  const rate = Number($("loanRate").value);
  const count = Number($("loanCount").value);
  const firstDue = $("loanFirstDue").value;
  const method = $("loanMethod").value;

  if (
    !person ||
    person.length > 100 ||
    !Number.isFinite(principal) ||
    principal <= 0 ||
    !Number.isFinite(rate) ||
    rate < 0 ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 600 ||
    !firstDue
  ) {
    $("loanError").textContent =
      "Confira os campos. Use até 600 parcelas.";

    return;
  }

  if (!currentUser) {
    $("loanError").textContent =
      "Entre na sua conta para cadastrar um empréstimo.";

    return;
  }

  const button = $("saveLoan");

  button.disabled = true;
  button.textContent = "Salvando...";

  try {
    const calculation = calculateLoan(
      principal,
      rate,
      count,
      method
    );

    const installments = makeInstallments(
      count,
      firstDue,
      calculation.installment
    );

    await saveLoan({
      person,
      principal,
      rate,
      count,
      firstDue,
      method,
      installment: calculation.installment,
      total: calculation.total,
      interest: calculation.interest,
      notes: $("loanNotes").value.trim(),
      installments,
      status: "active"
    });

    event.target.reset();

    $("loanFirstDue").value = todayISO();
    $("loanPreview").hidden = true;

    await loadLoans();

    go("loans");

  } catch (error) {
    console.error(error);

    $("loanError").textContent =
      "Não foi possível salvar. Confira sua conexão e as regras do Firestore.";

  } finally {
    button.disabled = false;
    button.textContent = "Cadastrar empréstimo";
  }
});


/* =========================================================
   RESUMO DOS EMPRÉSTIMOS
========================================================= */

function loanTotals(loan) {
  const installments = Array.isArray(loan.installments)
    ? loan.installments
    : [];

  const received = installments
    .filter(item => item.paid)
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const pending = installments
    .filter(item => !item.paid)
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const paidCount = installments.filter(item => item.paid).length;

  return {
    received,
    pending,
    paidCount,
    totalCount: installments.length
  };
}


/* =========================================================
   PAINEL INICIAL
========================================================= */

function renderDashboard() {
  const principal = loans.reduce(
    (sum, loan) => sum + Number(loan.principal || 0),
    0
  );

  const received = loans.reduce(
    (sum, loan) => sum + loanTotals(loan).received,
    0
  );

  const pending = loans.reduce(
    (sum, loan) => sum + loanTotals(loan).pending,
    0
  );

  const active = loans.filter(
    loan => loanTotals(loan).pending > 0
  ).length;

  $("statLent").textContent = money(principal);
  $("statReceived").textContent = money(received);
  $("statPending").textContent = money(pending);
  $("statActive").textContent = active;

  const upcoming = loans
    .flatMap(loan =>
      (loan.installments || [])
        .filter(item => !item.paid)
        .map(item => ({
          person: loan.person,
          ...item
        }))
    )
    .sort((a, b) =>
      String(a.dueDate).localeCompare(String(b.dueDate))
    )
    .slice(0, 8);

  $("upcomingRows").innerHTML = upcoming.length
    ? upcoming.map(item => {
        const overdue = item.dueDate < todayISO();

        return `
          <tr>
            <td><strong>${safe(item.person)}</strong></td>
            <td>${dateBR(item.dueDate)}</td>
            <td>${money(item.amount)}</td>
            <td>
              <span class="${overdue ? "status-overdue" : "status-pending"}">
                ${overdue ? "Atrasada" : "Pendente"}
              </span>
            </td>
          </tr>
        `;
      }).join("")
    : `
      <tr>
        <td colspan="4" class="empty-cell">
          Nenhuma parcela pendente. Cadastre um empréstimo para começar.
        </td>
      </tr>
    `;
}


/* =========================================================
   LISTA DE EMPRÉSTIMOS
========================================================= */

function renderLoans() {
  const term = $("loanSearch")
    .value
    .trim()
    .toLocaleLowerCase("pt-BR");

  const filtered = loans.filter(loan =>
    String(loan.person || "")
      .toLocaleLowerCase("pt-BR")
      .includes(term)
  );

  $("loanList").innerHTML = filtered.length
    ? filtered.map(loan => {
        const totals = loanTotals(loan);
        const finished = totals.pending <= 0;

        const progress = totals.totalCount
          ? Math.round(
              totals.paidCount / totals.totalCount * 100
            )
          : 0;

        return `
          <article class="loan-card">

            <div class="loan-card-head">
              <div>
                <h3>${safe(loan.person)}</h3>
                <p>
                  ${safe(loan.method === "price" ? "Tabela Price" : "Juros simples")}
                  · ${totals.totalCount} parcelas
                </p>
              </div>

              <span class="${finished ? "status-paid" : "status-pending"}">
                ${finished ? "Concluído" : "Em andamento"}
              </span>
            </div>

            <div class="loan-card-values">

              <div>
                <span>Valor emprestado</span>
                <strong>${money(loan.principal)}</strong>
              </div>

              <div>
                <span>Falta receber</span>
                <strong>${money(totals.pending)}</strong>
              </div>

              <div>
                <span>Já recebido</span>
                <strong>${money(totals.received)}</strong>
              </div>

            </div>

            <div
              class="loan-progress"
              role="progressbar"
              aria-label="Parcelas pagas"
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow="${progress}"
            >
              <span style="width:${progress}%"></span>
            </div>

            <p class="loan-progress-label">
              ${totals.paidCount} de ${totals.totalCount} parcelas pagas
              · Parcela de ${money(loan.installment)}
            </p>

            <details class="installment-details">

              <summary>Ver parcelas e pagamentos</summary>

              <div class="installment-list">

                ${(loan.installments || []).map(item => {
                  const overdue =
                    !item.paid && item.dueDate < todayISO();

                  return `
                    <div class="installment-row">

                      <div>
                        <strong>Parcela ${item.number}</strong>
                        <small>
                          Vencimento: ${dateBR(item.dueDate)}
                          ${overdue ? " · Atrasada" : ""}
                        </small>
                      </div>

                      <strong>${money(item.amount)}</strong>

                      <button
                        class="btn ${item.paid ? "btn-outline" : "btn-primary"} btn-small"
                        data-toggle-payment="${loan.id}"
                        data-installment="${item.number}"
                        type="button"
                      >
                        ${item.paid ? "Desfazer" : "Marcar paga"}
                      </button>

                    </div>
                  `;
                }).join("")}

              </div>

            </details>

            ${loan.notes ? `
              <p class="loan-note">${safe(loan.notes)}</p>
            ` : ""}

            <div class="loan-actions">

              <button
                class="text-button"
                data-print-loan="${loan.id}"
                type="button"
              >
                Imprimir resumo
              </button>

              <button
                class="delete-button"
                data-delete-loan="${loan.id}"
                type="button"
                aria-label="Excluir empréstimo"
              >
                Excluir
              </button>

            </div>

          </article>
        `;
      }).join("")
    : `
      <div class="empty-state">
        ${term
          ? "Nenhum empréstimo encontrado."
          : "Nenhum empréstimo cadastrado ainda."
        }
      </div>
    `;

  document.querySelectorAll("[data-toggle-payment]").forEach(button => {
    button.addEventListener("click", () => {
      togglePayment(
        button.dataset.togglePayment,
        Number(button.dataset.installment)
      );
    });
  });

  document.querySelectorAll("[data-delete-loan]").forEach(button => {
    button.addEventListener("click", () => {
      deleteLoan(button.dataset.deleteLoan);
    });
  });

  document.querySelectorAll("[data-print-loan]").forEach(button => {
    button.addEventListener("click", () => {
      printLoan(button.dataset.printLoan);
    });
  });
}


listen("loanSearch", "input", renderLoans);


/* =========================================================
   PAGAMENTOS
========================================================= */

async function togglePayment(id, number) {
  const loan = loans.find(item => item.id === id);

  if (!loan || !currentUser) return;

  const installments = loan.installments.map(item =>
    item.number === number
      ? {
          ...item,
          paid: !item.paid,
          paidAt: item.paid ? null : todayISO()
        }
      : item
  );

  try {
    await updateDoc(
      doc(
        db,
        "usuarios",
        currentUser.uid,
        "emprestimos",
        id
      ),
      {
        installments,
        status: installments.every(item => item.paid)
          ? "paid"
          : "active",
        updatedAt: serverTimestamp()
      }
    );

    await loadLoans();

  } catch (error) {
    console.error(error);

    alert(
      "Não foi possível atualizar o pagamento. Tente novamente."
    );
  }
}


/* =========================================================
   EXCLUSÃO
========================================================= */

async function deleteLoan(id) {
  if (!currentUser) return;

  const confirmed = confirm(
    "Excluir este empréstimo e todas as parcelas vinculadas? Essa ação não pode ser desfeita."
  );

  if (!confirmed) return;

  try {
    await deleteDoc(
      doc(
        db,
        "usuarios",
        currentUser.uid,
        "emprestimos",
        id
      )
    );

    await loadLoans();

  } catch (error) {
    console.error(error);

    alert("Não foi possível excluir o empréstimo.");
  }
}


/* =========================================================
   IMPRESSÃO DOS EMPRÉSTIMOS
========================================================= */

function printLoan(id) {
  const loan = loans.find(item => item.id === id);

  if (!loan) return;

  fillPrintSummary({
    principal: loan.principal,
    rate: loan.rate,
    count: loan.count,
    installment: loan.installment,
    total: loan.total,
    interest: loan.interest,
    method: loan.method
  }, loan.person);
}


/* =========================================================
   ATUALIZAÇÃO GERAL
========================================================= */

function renderAll() {
  renderDashboard();
  renderLoans();
}


/* =========================================================
   ESTADO DE LOGIN
========================================================= */

onAuthStateChanged(auth, async user => {
  currentUser = user;

  $("authScreen").hidden = !!user;
  $("appShell").hidden = !user;

  if (user) {
    const display =
      user.displayName ||
      user.email?.split("@")[0] ||
      "Minha conta";

    $("userName").textContent = display;
    $("userEmail").textContent = user.email || "";

    $("userAvatar").textContent =
      display.charAt(0).toUpperCase();

    try {
      await loadLoans();

    } catch (error) {
      console.error(error);

      alert(
        "Não foi possível carregar os empréstimos. Confira as regras do Firestore e sua conexão."
      );
    }

  } else {
    loans = [];
    renderAll();
  }
});
