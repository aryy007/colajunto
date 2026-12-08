import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import {
  getFirestore, collection, doc, setDoc, getDoc, addDoc, deleteDoc,
  query, where, onSnapshot, getDocs, updateDoc, arrayUnion
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAJZKPwN7qb7bwLkMZv0Yt52b8-BQcpJak",
  authDomain: "colajunto.firebaseapp.com",
  projectId: "colajunto",
  storageBucket: "colajunto.firebasestorage.app",
  messagingSenderId: "961544320339",
  appId: "1:961544320339:web:e0c85498d4061bbbb55da6",
  measurementId: "G-9J1J2LKKCD"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const TODAY_STR = new Date().toISOString().split("T")[0];
let currentDate = new Date();
let selectedDateStr = TODAY_STR;
let activeFilter = "all";
let currentUser = null;
let calendars = [];
let events = [];
let unsubCals = null;
let unsubEvents = null;
let userProfile = { name: "Você", avatar: "💖" };

const months = ["JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"];

const authModal = document.getElementById("authModal");
const profileModal = document.getElementById("profileModal");

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  if (user) {
    authModal.classList.remove("open");
    await loadUserProfile();
    listenToCalendars();
  } else {
    if (unsubCals) unsubCals();
    if (unsubEvents) unsubEvents();
    calendars = [];
    events = [];
    document.getElementById("profileBtn").textContent = "👤";
    renderCalendarPills();
    renderCalendar();
    renderEvents();
    authModal.classList.add("open");
  }
});

async function loadUserProfile() {
  try {
    const snap = await getDoc(doc(db, "users", currentUser.uid));
    if (snap.exists()) {
      userProfile = snap.data();
    } else {
      const defaultName = currentUser.email ? currentUser.email.split("@")[0] : "Você";
      userProfile = { name: defaultName, avatar: "💖", email: currentUser.email || "" };
      await setDoc(doc(db, "users", currentUser.uid), userProfile);
    }
    document.getElementById("profileBtn").textContent = userProfile.avatar;
  } catch (err) {
    console.error("Erro ao carregar perfil:", err);
  }
}

function listenToCalendars() {
  if (unsubCals) unsubCals();
  const q = query(collection(db, "calendars"), where("members", "array-contains", currentUser.uid));

  unsubCals = onSnapshot(q, async (snapshot) => {
    calendars = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));

    if (calendars.length === 0) {
      await createCalendar("Meu Pessoal", "#FFC107");
      return;
    }

    renderCalendarPills();
    listenToEvents();
  }, (err) => {
    alert("Erro no Firestore: " + err.message);
  });
}

function listenToEvents() {
  if (unsubEvents) unsubEvents();
  const calIds = calendars.map(c => c.id);
  if (calIds.length === 0) return;

  const q = query(collection(db, "events"), where("calendar", "in", calIds.slice(0, 10)));
  unsubEvents = onSnapshot(q, (snapshot) => {
    events = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    renderCalendar();
    renderEvents();
  });
}

async function createCalendar(name, color) {
  const code = "COLA-" + Math.floor(1000 + Math.random() * 9000);
  const newRef = doc(collection(db, "calendars"));
  await setDoc(newRef, {
    name,
    color,
    code,
    textLight: color === "#F5007D",
    members: [currentUser.uid]
  });
  return code;
}

function syncToPhoneCalendar(ev) {
  const cleanDate = ev.date.replace(/-/g, "");
  const [hh, mm] = ev.time.split(":");
  const endHour = String((parseInt(hh, 10) + 1) % 24).padStart(2, "0");

  const start = `${cleanDate}T${hh}${mm}00`;
  const end = `${cleanDate}T${endHour}${mm}00`;

  const url = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(ev.title)}&dates=${start}/${end}&details=${encodeURIComponent("Criado via ColaJunto")}`;
  window.open(url, "_blank");
}

function renderCalendarPills() {
  const bar = document.getElementById("calendarFilters");
  const select = document.getElementById("evCalendar");

  if (!currentUser) {
    bar.innerHTML = `<div class="empty-state" style="width:100%;padding:10px;">Entre com seu e-mail para ver seus calendários ✦</div>`;
    select.innerHTML = "";
    return;
  }

  bar.innerHTML = `<button class="cal-pill ${activeFilter === "all" ? "active" : ""}" data-cal="all">✦ Todos</button>` +
    calendars.map(cal => `
      <button class="cal-pill ${activeFilter === cal.id ? "active" : ""}" data-cal="${cal.id}">
        <span class="dot" style="background: ${cal.color};"></span> ${cal.name}
      </button>
    `).join("");

  select.innerHTML = calendars.map(cal => `
    <option value="${cal.id}">${cal.name} (${cal.code})</option>
  `).join("");

  document.querySelectorAll(".cal-pill").forEach(btn => {
    btn.onclick = () => {
      activeFilter = btn.dataset.cal;
      renderCalendarPills();
      renderCalendar();
      renderEvents();
    };
  });
}

function renderCalendar() {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  document.getElementById("monthLabel").textContent = `${months[month]} ${year}`;

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const grid = document.getElementById("daysGrid");
  grid.innerHTML = "";

  for (let i = 0; i < firstDay; i++) {
    const empty = document.createElement("div");
    empty.className = "day-cell empty";
    grid.appendChild(empty);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const cell = document.createElement("div");
    cell.className = "day-cell";
    if (dateStr === selectedDateStr) cell.classList.add("selected");
    if (dateStr === TODAY_STR) cell.classList.add("today");

    cell.innerHTML = `<span>${day}</span>`;

    const dayEvents = events.filter(e => e.date === dateStr && (activeFilter === "all" || e.calendar === activeFilter));
    if (dayEvents.length > 0) {
      const dotsDiv = document.createElement("div");
      dotsDiv.className = "event-dots";
      dayEvents.slice(0, 3).forEach(ev => {
        const calObj = calendars.find(c => c.id === ev.calendar);
        const dot = document.createElement("span");
        dot.style.backgroundColor = calObj ? calObj.color : "#F5007D";
        dotsDiv.appendChild(dot);
      });
      cell.appendChild(dotsDiv);
    }

    cell.onclick = () => {
      selectedDateStr = dateStr;
      renderCalendar();
      renderEvents();
    };

    grid.appendChild(cell);
  }
}

function renderEvents() {
  const list = document.getElementById("eventsList");
  const [, m, d] = selectedDateStr.split("-");
  document.getElementById("selectedDateTitle").textContent = `✦ Agenda de ${d}/${m}`;

  const filtered = events
    .filter(e => e.date === selectedDateStr && (activeFilter === "all" || e.calendar === activeFilter))
    .sort((a, b) => a.time.localeCompare(b.time));

  if (filtered.length === 0) {
    list.innerHTML = `<div class="empty-state">Nenhum compromisso marcado por aqui ainda ✦</div>`;
    return;
  }

  list.innerHTML = filtered.map(ev => {
    const calObj = calendars.find(c => c.id === ev.calendar) || { name: "Geral", color: "#CBA4F5", textLight: false };
    const textColor = calObj.textLight ? "#FFFFFF" : "#1E1938";

    return `
      <div class="event-card" style="background: ${calObj.color}; color: ${textColor};">
        <div class="event-info">
          <h3>${ev.title}</h3>
          <div class="event-meta">⏰ ${ev.time} ${ev.authorName ? `• ${ev.authorAvatar || "✦"} ${ev.authorName}` : ""}</div>
        </div>
        <div class="event-actions">
          <span class="event-tag">${calObj.name}</span>
          <button class="btn-delete-ev btn-sync-ev" data-id="${ev.id}" title="Salvar na agenda do celular">📅</button>
          <button class="btn-delete-ev btn-del-ev" data-id="${ev.id}" title="Remover">✕</button>
        </div>
      </div>
    `;
  }).join("");

  document.querySelectorAll(".btn-sync-ev").forEach(btn => {
    btn.onclick = () => {
      const ev = events.find(e => e.id === btn.dataset.id);
      if (ev) syncToPhoneCalendar(ev);
    };
  });

  document.querySelectorAll(".btn-del-ev").forEach(btn => {
    btn.onclick = async () => {
      try {
        await deleteDoc(doc(db, "events", btn.dataset.id));
      } catch (err) {
        alert("Erro ao excluir: " + err.message);
      }
    };
  });
}

// Login e Cadastro com E-mail e Senha
document.getElementById("loginEmailBtn").onclick = async () => {
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;
  if (!email || !password) return alert("Preencha o e-mail e a senha!");

  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (err) {
    if (err.code === "auth/invalid-credential" || err.code === "auth/user-not-found" || err.code === "auth/wrong-password") {
      alert("E-mail ou senha incorretos. Se ainda não tem conta, clique em 'Criar Conta'!");
    } else {
      alert("Erro ao entrar: " + err.message);
    }
  }
};

document.getElementById("registerEmailBtn").onclick = async () => {
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;
  if (!email || password.length < 6) return alert("Digite um e-mail válido e uma senha com pelo menos 6 caracteres!");

  try {
    await createUserWithEmailAndPassword(auth, email, password);
    alert("Conta criada com sucesso! ✦");
  } catch (err) {
    if (err.code === "auth/email-already-in-use") {
      alert("Esse e-mail já possui conta! Clique em 'Entrar'.");
    } else {
      alert("Erro ao criar conta: " + err.message);
    }
  }
};

document.getElementById("prevMonth").onclick = () => { currentDate.setMonth(currentDate.getMonth() - 1); renderCalendar(); };
document.getElementById("nextMonth").onclick = () => { currentDate.setMonth(currentDate.getMonth() + 1); renderCalendar(); };

document.getElementById("themeToggle").onclick = (e) => {
  document.body.classList.toggle("dark-mode");
  e.target.textContent = document.body.classList.contains("dark-mode") ? "☀️" : "🌙";
};

const eventModal = document.getElementById("eventModal");
document.getElementById("openModalBtn").onclick = () => {
  if (!currentUser) return authModal.classList.add("open");
  document.getElementById("evDate").value = selectedDateStr;
  eventModal.classList.add("open");
};
document.getElementById("closeModalBtn").onclick = () => eventModal.classList.remove("open");

document.getElementById("saveEventBtn").onclick = async () => {
  const title = document.getElementById("evTitle").value.trim();
  const date = document.getElementById("evDate").value || selectedDateStr;
  const time = document.getElementById("evTime").value;
  const calendar = document.getElementById("evCalendar").value;
  if (!title || !calendar) return alert("Preencha o título e selecione um calendário!");

  try {
    await addDoc(collection(db, "events"), {
      date,
      title,
      time,
      calendar,
      createdBy: currentUser.uid,
      authorName: userProfile.name,
      authorAvatar: userProfile.avatar
    });

    selectedDateStr = date;
    document.getElementById("evTitle").value = "";
    eventModal.classList.remove("open");
  } catch (err) {
    alert("Erro ao salvar compromisso: " + err.message);
  }
};

const calModal = document.getElementById("calModal");
document.getElementById("manageCalBtn").onclick = () => {
  if (!currentUser) return authModal.classList.add("open");
  calModal.classList.add("open");
};
document.getElementById("closeCalModalBtn").onclick = () => calModal.classList.remove("open");

document.getElementById("createCalBtn").onclick = async () => {
  const name = document.getElementById("newCalName").value.trim();
  const color = document.getElementById("newCalColor").value;
  if (!name) return alert("Digite um nome para o calendário!");

  try {
    const code = await createCalendar(name, color);
    document.getElementById("newCalName").value = "";
    alert(`Calendário "${name}" criado!\nCódigo: ${code}\nEnvie esse código para o seu namorado entrar!`);
  } catch (err) {
    alert("Erro ao criar calendário: " + err.message);
  }
};

document.getElementById("joinCalBtn").onclick = async () => {
  const code = document.getElementById("joinCalCode").value.trim().toUpperCase();
  if (!code) return alert("Digite o código de convite!");

  try {
    const q = query(collection(db, "calendars"), where("code", "==", code));
    const snap = await getDocs(q);

    if (snap.empty) {
      alert("Código não encontrado!");
      return;
    }

    const calDoc = snap.docs[0];
    await updateDoc(doc(db, "calendars", calDoc.id), {
      members: arrayUnion(currentUser.uid)
    });

    document.getElementById("joinCalCode").value = "";
    calModal.classList.remove("open");
    alert(`Você entrou em "${calDoc.data().name}"!`);
  } catch (err) {
    alert("Erro ao entrar no calendário: " + err.message);
  }
};

// Perfil e Logout
let selectedAvatar = "💖";

document.querySelectorAll(".avatar-opt").forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll(".avatar-opt").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    selectedAvatar = btn.dataset.avatar;
  };
});

document.getElementById("profileBtn").onclick = () => {
  if (!currentUser) {
    authModal.classList.add("open");
    return;
  }
  document.getElementById("loggedEmailLabel").textContent = `Logado como: ${currentUser.email}`;
  document.getElementById("profileName").value = userProfile.name || "";
  selectedAvatar = userProfile.avatar || "💖";
  document.querySelectorAll(".avatar-opt").forEach(b => {
    b.classList.toggle("active", b.dataset.avatar === selectedAvatar);
  });
  profileModal.classList.add("open");
};

document.getElementById("closeProfileBtn").onclick = () => profileModal.classList.remove("open");

document.getElementById("saveProfileBtn").onclick = async () => {
  const name = document.getElementById("profileName").value.trim() || "Você";
  userProfile = { name, avatar: selectedAvatar, email: currentUser.email };
  try {
    await setDoc(doc(db, "users", currentUser.uid), userProfile);
    document.getElementById("profileBtn").textContent = userProfile.avatar;
    profileModal.classList.remove("open");
  } catch (err) {
    alert("Erro ao salvar perfil: " + err.message);
  }
};

document.getElementById("logoutBtn").onclick = async () => {
  await signOut(auth);
  profileModal.classList.remove("open");
};

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(err => console.log("SW erro:", err));
  });
}

renderCalendarPills();
renderCalendar();
renderEvents();