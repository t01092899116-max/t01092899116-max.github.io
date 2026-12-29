"use strict";
// 과정 — web client. Talks only to the same-origin API described in API.md.

const TOKEN_KEY = "georeum.preview.v1.token";
const state = { token: localStorage.getItem(TOKEN_KEY), user: null };
const app = document.getElementById("app");

const ERROR_TEXT = {
  invalid_credentials: "아이디 또는 비밀번호가 올바르지 않아요.",
  username_taken: "이미 사용 중인 아이디예요.",
  invalid_username: "아이디는 영문·숫자·밑줄(_) 3–32자로 정해 주세요.",
  invalid_password: "비밀번호는 8–128자로 정해 주세요.",
  journey_not_found: "여정을 찾을 수 없어요. 비공개이거나 삭제된 여정일 수 있어요.",
  forbidden: "이 여정의 작성자만 할 수 있어요.",
  cannot_accompany_own: "내 여정에는 동행할 수 없어요.",
  entry_not_found: "기록을 찾을 수 없어요. 비공개로 바뀌었거나 삭제된 기록일 수 있어요.",
  cannot_react_own: "내 기록에는 반응할 수 없어요.",
  unauthorized: "다시 로그인해 주세요.",
  body_too_large: "내용이 너무 길어요.",
};

class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function api(method, path, body) {
  try { return await PreviewAPI.request(method, path, body, state.token); }
  catch (e) {
    if (e.status === 401 && state.token && e.code === "unauthorized") {
      setToken(null); state.user = null; location.hash = "#/login";
    }
    throw e;
  }
}

function setToken(token) {
  state.token = token;
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

// ------------------------------------------------------------------ DOM helpers

function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v === null || v === undefined) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

function mount(...nodes) {
  app.replaceChildren(...nodes.filter(Boolean));
  window.scrollTo(0, 0);
}

let toastTimer = null;
function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2400);
}

const dateFmt = new Intl.DateTimeFormat("ko-KR", {
  year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit",
});
function fmtDate(iso) { return dateFmt.format(new Date(iso)); }

function relTime(iso) {
  const sec = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (sec < 60) return "방금 전";
  if (sec < 3600) return Math.floor(sec / 60) + "분 전";
  if (sec < 86400) return Math.floor(sec / 3600) + "시간 전";
  if (sec < 86400 * 7) return Math.floor(sec / 86400) + "일 전";
  return fmtDate(iso);
}

function visibilityBadge(j) {
  return j.visibility === "public"
    ? h("span", { class: "badge public" }, "공개")
    : h("span", { class: "badge" }, "비공개");
}

async function withBusy(button, fn) {
  button.disabled = true;
  try { return await fn(); } finally { button.disabled = false; }
}

// ------------------------------------------------------------------ reactions
// No likes: three kinds of response. Counts go only to the entry's author (the API sends
// reaction_counts only to them); everyone else sees just their own choice, never who reacted.

const REACTIONS = [
  ["cheer", "응원해요"],
  ["been_there", "나도 겪었어요"],
  ["learned", "배웠어요"],
];

function reactionBar(entry) {
  const wrap = h("div", { class: "reactions" });
  function render() {
    if (entry.reaction_counts) {
      const total = REACTIONS.reduce((n, [k]) => n + entry.reaction_counts[k], 0);
      wrap.replaceChildren(h("p", { class: "reaction-summary" },
        h("span", { class: "reaction-note" }, "받은 반응 · 나만 보여요"),
        total === 0 ? h("span", {}, "아직 없어요")
          : REACTIONS.map(([k, label]) => h("span", { class: entry.reaction_counts[k] ? "" : "zero" },
              label + " " + entry.reaction_counts[k]))));
      return;
    }
    const buttons = REACTIONS.map(([kind, label]) => {
      const on = entry.my_reaction === kind;
      return h("button", {
        type: "button", class: "reaction", "aria-pressed": on ? "true" : "false",
        title: on ? "다시 누르면 취소돼요" : null,
        onclick: () => choose(on ? null : kind),
      }, label);
    });
    wrap.replaceChildren(h("div", { class: "reaction-row", role: "group", "aria-label": "이 기록에 반응하기" },
      buttons));
  }
  async function choose(kind) {
    wrap.querySelectorAll("button").forEach((b) => { b.disabled = true; });
    try {
      const path = "/api/entries/" + entry.id + "/reaction";
      const res = kind ? await api("PUT", path, { kind }) : await api("DELETE", path);
      entry.my_reaction = res.my_reaction;
    } catch (e) {
      toast(e.message);
    }
    render();
  }
  render();
  return wrap;
}

// ------------------------------------------------------------------ screens

function authScreen(mode) {
  const isSignup = mode === "signup";
  const err = h("p", { class: "form-error", role: "alert" });
  const submit = h("button", { class: "btn block", type: "submit" }, isSignup ? "가입하고 시작하기" : "로그인");
  const fields = [
    h("label", {}, "아이디",
      h("input", { type: "text", name: "username", autocomplete: "username", autocapitalize: "off",
                   spellcheck: "false", required: true, minlength: "3", maxlength: "32" }),
      isSignup ? h("span", { class: "hint" }, "영문·숫자·밑줄(_) 3–32자") : null),
    h("label", {}, "비밀번호",
      h("input", { type: "password", name: "password", required: true, minlength: "8", maxlength: "128",
                   autocomplete: isSignup ? "new-password" : "current-password" }),
      isSignup ? h("span", { class: "hint" }, "8자 이상") : null),
  ];
  if (isSignup) {
    fields.push(h("label", {}, "비밀번호 확인",
      h("input", { type: "password", name: "password2", required: true, autocomplete: "new-password" })));
  }
  const form = h("form", {
    novalidate: true,
    onsubmit: (e) => {
      e.preventDefault();
      err.textContent = "";
      const fd = new FormData(form);
      const username = String(fd.get("username") || "").trim();
      const password = String(fd.get("password") || "");
      if (isSignup && password !== fd.get("password2")) {
        err.textContent = "비밀번호 확인이 일치하지 않아요.";
        return;
      }
      withBusy(submit, async () => {
        try {
          if (isSignup) await api("POST", "/api/auth/signup", { username, password });
          const res = await api("POST", "/api/auth/login", { username, password });
          setToken(res.token);
          state.user = res.user;
          location.hash = "#/";
        } catch (e2) {
          err.textContent = e2.message;
        }
      });
    },
  }, fields, err, submit);

  mount(h("section", { class: "auth" },
    h("h1", {}, "걸음"),
    h("p", { class: "tagline" }, "오늘의 시도를 사진으로 남기고, 서로의 다음 걸음에 동행하세요."),
    form,
    h("button", { class: "btn secondary block", type: "button", onclick: async () => {
      try { const res = await api("POST", "/api/auth/guest"); setToken(res.token); state.user=res.user; location.hash="#/"; }
      catch (e) { err.textContent=e.message; }
    } }, "가입 없이 체험하기"),
    h("p", { class: "switch" },
      isSignup ? "이미 계정이 있나요? " : "처음이신가요? ",
      h("a", { href: isSignup ? "#/login" : "#/signup" }, isSignup ? "로그인" : "가입하기"))));
  form.querySelector("input").focus();
}

function newJourneyScreen() {
  const err = h("p", { class: "form-error", role: "alert" });
  const submit = h("button", { class: "btn block", type: "submit" }, "여정 시작하기");
  const form = h("form", {
    novalidate: true,
    onsubmit: (e) => {
      e.preventDefault();
      err.textContent = "";
      const fd = new FormData(form);
      const title = String(fd.get("title") || "").trim();
      if (!title) { err.textContent = "여정 이름을 적어 주세요."; return; }
      withBusy(submit, async () => {
        try {
          const res = await api("POST", "/api/journeys", {
            title,
            description: String(fd.get("description") || ""),
            visibility: fd.get("visibility") === "public" ? "public" : "private",
          });
          location.hash = "#/j/" + res.journey.id;
        } catch (e2) {
          err.textContent = e2.message;
        }
      });
    },
  },
  h("label", {}, "여정 이름",
    h("input", { type: "text", name: "title", required: true, maxlength: "100",
                 placeholder: "예: 독학으로 기타 배우기" })),
  h("label", {}, "어떤 과정인가요?",
    h("textarea", { name: "description", maxlength: "2000",
                    placeholder: "왜 시작했는지, 어디까지 가 보고 싶은지 (선택)" })),
  h("fieldset", {},
    h("legend", {}, "공개 범위"),
    h("label", { class: "choice" },
      h("input", { type: "radio", name: "visibility", value: "private", checked: true }),
      h("span", {}, h("strong", {}, "비공개 (기본)"), h("span", { class: "hint" }, "나만 볼 수 있어요."))),
    h("label", { class: "choice" },
      h("input", { type: "radio", name: "visibility", value: "public" }),
      h("span", {}, h("strong", {}, "공개"), h("span", { class: "hint" }, "누구나 보고 이 여정에 동행할 수 있어요.")))),
  err, submit);

  mount(h("a", { class: "back", href: "#/" }, "← 홈"),
    h("h1", { class: "section-title" }, "새 여정"),
    form);
  form.querySelector("input").focus();
}

async function journeyScreen(id) {
  mount(h("a", { class: "back", href: "#/" }, "← 홈"), h("p", { class: "loading" }, "불러오는 중…"));
  let journey, entries;
  try {
    [journey, entries] = await Promise.all([
      api("GET", "/api/journeys/" + id).then((r) => r.journey),
      api("GET", "/api/journeys/" + id + "/entries").then((r) => r.entries),
    ]);
  } catch (e) {
    mount(h("a", { class: "back", href: "#/" }, "← 홈"),
      h("div", { class: "empty" }, h("p", {}, e.message)));
    return;
  }

  const head = h("section", { class: "journey-head" });
  const timeline = h("ol", { class: "timeline" });
  const timelineEmpty = h("p", { class: "empty" },
    journey.is_owner ? "첫 기록을 남겨 과정을 시작해 보세요." : "아직 기록이 없어요.");

  // Owner-only management: "view" | "edit" | "confirm-delete".
  let mode = "view";
  function setMode(next) {
    mode = next;
    renderHead();
  }

  function visibilityNote(from, to) {
    const n = journey.companion_count;
    if (from === "public" && to === "private") {
      return "비공개로 바꾸면 다른 계정의 목록·상세·기록에서 모두 보이지 않아요. " +
        (n ? "다시 공개하면 기존 동행 " + n + "명은 알림 없이 그대로 복원돼요." : "");
    }
    if (from === "private" && to === "public") {
      return "공개하면 누구나 이 여정과 기록을 볼 수 있어요. " +
        (n ? "기존 동행 " + n + "명이 알림 없이 복원돼요." : "");
    }
    return "";
  }

  function renderEditForm() {
    const err = h("p", { class: "form-error", role: "alert" });
    const note = h("p", { class: "notice", hidden: true });
    const save = h("button", { class: "btn", type: "submit" }, "저장");
    const desc = h("textarea", { name: "description", maxlength: "2000", placeholder: "설명 (선택)" });
    desc.value = journey.description;
    const radio = (value, label, hint) => h("label", { class: "choice" },
      h("input", { type: "radio", name: "visibility", value, checked: journey.visibility === value }),
      h("span", {}, h("strong", {}, label), h("span", { class: "hint" }, hint)));
    const form = h("form", {
      class: "edit-form",
      novalidate: true,
      onchange: () => {
        const text = visibilityNote(journey.visibility, form.elements.visibility.value);
        note.textContent = text;
        note.hidden = !text;
      },
      onsubmit: (e) => {
        e.preventDefault();
        err.textContent = "";
        const title = form.elements.title.value.trim();
        if (!title) { err.textContent = "여정 이름을 적어 주세요."; return; }
        const changes = {};
        if (title !== journey.title) changes.title = title;
        if (desc.value.trim() !== journey.description) changes.description = desc.value;
        const vis = form.elements.visibility.value;
        if (vis !== journey.visibility) changes.visibility = vis;
        if (!Object.keys(changes).length) { setMode("view"); return; }
        withBusy(save, async () => {
          try {
            const before = journey.visibility;
            journey = (await api("PATCH", "/api/journeys/" + id, changes)).journey;
            setMode("view");
            toast(before === journey.visibility ? "저장했어요."
              : journey.visibility === "private" ? "비공개로 바꿨어요." : "다시 공개했어요.");
          } catch (e2) {
            err.textContent = e2.message;
          }
        });
      },
    },
    h("h2", { class: "edit-title" }, "여정 수정"),
    h("label", {}, "여정 이름",
      h("input", { type: "text", name: "title", required: true, maxlength: "100", value: journey.title })),
    h("label", {}, "설명", desc),
    h("fieldset", {},
      h("legend", {}, "공개 범위"),
      radio("private", "비공개", "나만 볼 수 있어요."),
      radio("public", "공개", "누구나 보고 동행할 수 있어요.")),
    note, err,
    h("div", { class: "btn-row" },
      h("button", { type: "button", class: "btn secondary", onclick: () => setMode("view") }, "취소"),
      save));
    head.replaceChildren(form);
    form.elements.title.focus();
  }

  function deleteConfirm() {
    const cancel = h("button", {
      type: "button", class: "btn secondary",
      onclick: () => { setMode("view"); toast("삭제를 취소했어요."); },
    }, "취소");
    const confirmBtn = h("button", {
      type: "button", class: "btn danger",
      onclick: () => withBusy(confirmBtn, async () => {
        try {
          await api("DELETE", "/api/journeys/" + id);
            await removePhotos(entries.flatMap(e=>e.photos||[])).catch(()=>{});
          toast("여정을 삭제했어요.");
          location.hash = "#/?scope=mine";
        } catch (e) {
          toast(e.message);
        }
      }),
    }, "영구 삭제");
    const box = h("div", {
      class: "confirm", role: "alertdialog", "aria-modal": "false",
      "aria-labelledby": "delete-title", "aria-describedby": "delete-desc",
      onkeydown: (e) => { if (e.key === "Escape") cancel.click(); },
    },
    h("p", { class: "confirm-title", id: "delete-title" }, "이 여정을 삭제할까요?"),
    h("p", { id: "delete-desc" },
      "‘" + journey.title + "’ 여정과 기록 " + journey.entry_count + "개, 동행 " +
      journey.companion_count + "명 정보가 함께 삭제되며 되돌릴 수 없어요."),
    h("div", { class: "btn-row" }, cancel, confirmBtn));
    setTimeout(() => cancel.focus(), 0);
    return box;
  }

  function renderHead() {
    if (mode === "edit") { renderEditForm(); return; }
    const actions = h("div", { class: "journey-actions" });
    if (journey.is_owner) {
      actions.append(h("div", { class: "btn-row" },
        h("button", { type: "button", class: "btn secondary", onclick: () => setMode("edit") }, "수정"),
        h("button", { type: "button", class: "btn danger-outline",
                      "aria-expanded": mode === "confirm-delete" ? "true" : "false",
                      onclick: () => setMode("confirm-delete") }, "삭제")));
      if (mode === "confirm-delete") actions.append(deleteConfirm());
    } else {
      const btn = h("button", {
        type: "button",
        class: journey.is_accompanying ? "btn secondary block" : "btn block",
        "aria-pressed": journey.is_accompanying ? "true" : "false",
        onclick: () => withBusy(btn, async () => {
          try {
            if (journey.is_accompanying) {
              await api("DELETE", "/api/journeys/" + id + "/companions");
              journey = (await api("GET", "/api/journeys/" + id)).journey;
              toast("동행을 그만두었어요.");
            } else {
              journey = (await api("POST", "/api/journeys/" + id + "/companions")).journey;
              toast("이 여정에 동행합니다.");
            }
            renderHead();
          } catch (e) {
            toast(e.message);
          }
        }),
      }, journey.is_accompanying ? "동행 중 · 취소하기" : "이 여정에 동행하기");
      actions.append(btn);
    }
    head.replaceChildren(...[
      h("div", { class: "meta" },
        visibilityBadge(journey),
        journey.is_owner ? h("span", { class: "badge with" }, "내 여정") : h("span", {}, "@" + journey.owner.username)),
      h("h1", {}, journey.title),
      journey.description ? h("p", { class: "desc" }, journey.description) : null,
      h("div", { class: "meta" },
        h("span", {}, "기록 " + journey.entry_count),
        h("span", {}, "동행 " + journey.companion_count + "명"),
        h("span", {}, "시작 " + fmtDate(journey.created_at))),
      journey.is_owner || journey.visibility === "public" ? actions : null,
    ].filter(Boolean));
  }

  function renderEntries(){
    timeline.replaceChildren(...entries.map((e,i)=>h("li",{},post(journey,e,entries,i))));
    timelineEmpty.hidden=!!entries.length;
  }
  renderHead();
  renderEntries();
  mount(h("a",{class:"back",href:"#/"},"← 홈"),head,
    journey.is_owner?link("#/write?id="+id,"＋ 다음 걸음 기록하기","btn block"):null,
    h("h2",{class:"section-title"},"첫걸음부터 보기"),timeline,timelineEmpty);
  const target=parseHash().query.get("entry");
  if(entries.length)remember(journey,entries,target?entries.findIndex(e=>String(e.id)===target):entries.length-1);
  if(target)document.getElementById("entry"+target)?.scrollIntoView();
}

function parseHash() {
  const raw = location.hash.replace(/^#/, "") || "/";
  const [path, qs] = raw.split("?");
  return { path, query: new URLSearchParams(qs || "") };
}

async function route() {
  document.querySelector("dialog.reader")?.close();
  const { path, query } = parseHash();
  const publicPaths = ["/login", "/signup"];

  if (state.token && !state.user) {
    try {
      state.user = (await api("GET", "/api/me")).user;
    } catch (e) {
      if (e.status !== 401) { mount(h("p", { class: "empty" }, e.message)); return; }
    }
  }
  const loggedIn = Boolean(state.user);
  document.getElementById("topbar").hidden = !loggedIn;
  document.getElementById("me-name").textContent = loggedIn ? "@" + state.user.username : "";

  if (!loggedIn && !publicPaths.includes(path)) { location.replace("#/login"); return; }
  if (loggedIn && publicPaths.includes(path)) { location.replace("#/"); return; }

  navigation(path,loggedIn);
  let m;
  if (path === "/login") authScreen("login");
  else if (path === "/signup") authScreen("signup");
  else if (path === "/new") newJourneyScreen();
  else if (path === "/write") writeScreen(query.get("id")).catch(e=>toast(e.message));
  else if ((m = path.match(/^\/j\/(-?\d+)$/))) journeyScreen(m[1]);
  else stream(path).catch(e=>toast(e.message));
}

document.getElementById("logout-btn").addEventListener("click", async () => {
  try { await api("POST", "/api/auth/logout"); } catch (e) { /* token may already be invalid */ }
  setToken(null);
  state.user = null;
  location.hash = "#/login";
});

window.addEventListener("hashchange", route);
route();
