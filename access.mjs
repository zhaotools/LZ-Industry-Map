import { unpack } from "./codec.mjs";
const local = location.origin === "http://127.0.0.1:4179";
let client, user;
const main = document.querySelector("main");
export async function load() {
  if (local) {
    const r = await fetch("snapshot.json");
    if (!r.ok) throw Error("尚无本地快照，请运行周更新。");
    return r.json();
  }
  const { url, key } = await import("./config.mjs");
  client = window.supabase.createClient(url, key, {
    auth: { storageKey: "lz-industry-v1" },
  });
  const auth = client.auth;
  const {
    data: { session },
  } = await auth.getSession();
  if (!session) {
    login(auth);
    return;
  }
  user = session.user.id;
  const logout = document.querySelector("#logout");
  logout.hidden = false;
  logout.onclick = async () => {
    await auth.signOut({ scope: "local" });
    location.reload();
  };
  auth.onAuthStateChange((event, s) => {
    if (!s || s.user.id !== user) location.reload();
  });
  const query = () =>
    client
      .from("industry_snapshots")
      .select("payload")
      .order("week", { ascending: false })
      .order("generated", { ascending: false })
      .limit(1)
      .maybeSingle();
  const { data, error } = await query();
  if (error || !data) throw Error("未开通产业地图、权限已过期或暂无快照。");
  setInterval(async () => {
    const r = await client
      .from("industry_snapshots")
      .select("generated")
      .order("week", { ascending: false })
      .order("generated", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (
      !r.error &&
      (!r.data ||
        Date.parse(r.data.generated) > Date.parse(data.payload.generated))
    )
      location.reload();
  }, 300000);
  return unpack(data.payload);
}
export async function prefs(value) {
  const key = "industry-local-v1";
  if (local) {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    return JSON.parse(localStorage.getItem(key) || "{}");
  }
  const q = client.from("industry_preferences");
  const r = value
    ? await q.upsert({ user_id: user, value })
    : await q.select("value").maybeSingle();
  if (r.error) throw Error("偏好同步失败，请重试");
  return r.data?.value || {};
}

function login(auth) {
  main.innerHTML = `<section class="login"><img src="mark.svg" width="50" alt=""><h1>全球产业地图</h1>
  <p>使用老赵市场工具箱账号登录<br>本产品需单独开通产业地图权限</p>
  <form><input type="email" name="email" placeholder="邮箱" autocomplete="email" required>
  <input type="password" name="password" placeholder="密码" autocomplete="current-password" required>
  <div id="challenge"></div>
  <button class="primary" type="submit" disabled>登录</button>
  <p role="status">正在加载安全验证…</p>
  <button type="button" hidden>重新加载验证</button></form></section>`;
  const form = main.querySelector("form");
  const submit = form.querySelector("[type=submit]");
  const retry = form.querySelector("[type=button]");
  const status = form.querySelector("[role=status]");
  let token = "",
    busy = false,
    widget;
  function state(value, message, showRetry = false) {
    token = value;
    submit.disabled = busy || !token;
    retry.hidden = !showRetry;
    status.textContent = message;
  }
  const failed = (code) =>
    state(
      "",
      "安全验证未能完成，请检查网络或浏览器拦截设置。" +
        (code ? " 错误码 " + code : ""),
      true,
    );
  const script = document.createElement("script");
  script.src =
    "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  const timeout = setTimeout(failed, 20000);
  script.onerror = () => {
    clearTimeout(timeout);
    failed();
  };
  script.onload = () => {
    clearTimeout(timeout);
    try {
      state("", "请完成安全验证");
      widget = window.turnstile.render("#challenge", {
        sitekey: "0x4AAAAAAEkJSSJBMDInU2Cg",
        action: "member-login",
        size: "flexible",
        language: "zh-cn",
        theme: "light",
        callback: (value) => state(value, status.dataset.last || ""),
        "error-callback": (code) => {
          failed(code);
          return true;
        },
        "expired-callback": () => state("", "验证已过期，请重新验证。", true),
        "timeout-callback": () => state("", "验证超时，请重试。", true),
      });
    } catch {
      failed();
    }
  };
  retry.onclick = () => {
    if (widget == null) return location.reload();
    status.dataset.last = "";
    state("", "请重新验证");
    window.turnstile.reset(widget);
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (busy || !token) return;
    const captchaToken = token;
    busy = true;
    state("", "正在登录…");
    try {
      const { error, data } = await auth.signInWithPassword({
        email: form.elements.email.value.trim(),
        password: form.elements.password.value,
        options: { captchaToken },
      });
      if (error) throw error;
      if (!data?.session) throw Error("session");
      location.reload();
    } catch (error) {
      busy = false;
      const message =
        error.code === "invalid_credentials"
          ? "邮箱或密码不正确，请检查后重试。"
          : error.code === "email_not_confirmed"
            ? "请先完成邮箱确认。"
            : error.status === 429
              ? "尝试次数过多，请稍后再试。"
              : /captcha/i.test(error.code + " " + error.message)
                ? "安全验证失败，请重新验证。"
                : "暂时无法登录，请检查网络后重试。";
      status.dataset.last = message;
      state("", message, true);
      window.turnstile.reset(widget);
    }
  };
  document.head.append(script);
}
