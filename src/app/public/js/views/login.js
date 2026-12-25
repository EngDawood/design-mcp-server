import { api } from "../api.js";
import { button, field, h, input } from "../ui.js";

/** The login page. `done` runs once logged in. */
export function login(session, done) {
  const box = h("div", { className: "login-box" });
  const error = h("p", { className: "form-error", role: "alert", hidden: true });

  const form = (title, text, control, label, submit, ...more) => {
    const send = h("button", { className: "btn primary wide", type: "submit" }, label);
    error.hidden = true;
    box.replaceChildren(h("h1", {}, title), h("p", { className: "muted" }, text),
      h("form", { onsubmit: async (ev) => {
        ev.preventDefault();
        send.disabled = true;
        error.hidden = true;
        try { await submit(); } catch (e) { error.textContent = e.message; error.hidden = false; }
        send.disabled = false;
      } }, control, error, send), ...more.filter(Boolean));
    control.querySelector("input").focus();
  };

  const byEmail = (address = "") => {
    const email = input({ type: "email", name: "email", autocomplete: "email", required: true, value: address });
    form(session.title, "Log in with a one-time code sent to your email.", field("Email", email), "Email me a code", async () => {
      const { id } = await api("/auth/email", "POST", { email: email.value });
      byCode(id, email.value);
    }, button("Use the admin token instead", byToken, "ghost wide"));
  };

  const byCode = (id, address) => {
    const code = input({ name: "code", inputMode: "numeric", autocomplete: "one-time-code", maxLength: 11, placeholder: "8 digits", className: "otp", required: true });
    form("Check your email", `If ${address} can log in here, a code is on its way. It works for 10 minutes, in this browser only.`,
      field("Code", code), "Log in", async () => { await api("/auth/verify", "POST", { id, code: code.value }); await done(); },
      button("Use another address or send again", () => byEmail(address), "ghost wide"));
    code.addEventListener("input", () => { if (code.value.replace(/\D/g, "").length === 8) code.form.requestSubmit(); });
  };

  const byToken = () => {
    const token = input({ type: "password", name: "token", autocomplete: "current-password", required: true });
    form(session.title, "Log in with the worker's ADMIN_TOKEN secret.", field("Admin token", token), "Log in",
      async () => { await api("/auth/token", "POST", { token: token.value }); await done(); },
      session.emailLogin && button("Use email instead", () => byEmail(), "ghost wide"));
  };

  const page = h("div", { className: "login" }, h("div", { className: "login-card" }, h("img", { src: "/app/icon.svg", alt: "", width: 40, height: 40 }),
    session.problems.length > 0 && h("div", { className: "alert" }, h("div", {}, h("strong", {}, "This worker is not fully set up"), h("ul", {}, session.problems.map((p) => h("li", {}, p))))),
    box));
  queueMicrotask(() => (session.emailLogin ? byEmail() : byToken()));
  return page;
}
