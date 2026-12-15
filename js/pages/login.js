import { signIn, signUp, waitForUser } from '../firebase.js';

const msg = document.getElementById('authMsg');
const loginForm = document.getElementById('loginForm');
const signupForm = document.getElementById('signupForm');
const tabs = document.querySelectorAll('.tab');

// 이미 로그인되어 있으면 메인으로
waitForUser().then((user) => { if (user) location.replace('index.html'); });

// 처음에는 로그인 폼만 보이고, 회원가입 탭을 누르면 회원가입 폼만 보임
function showTab(name) {
  tabs.forEach((t) => {
    const on = t.dataset.tab === name;
    t.classList.toggle('active', on);
    t.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  loginForm.hidden = name !== 'login';
  signupForm.hidden = name !== 'signup';
  msg.textContent = '';
  (name === 'login' ? loginForm : signupForm).querySelector('input').focus();
}

tabs.forEach((tab) => tab.addEventListener('click', () => showTab(tab.dataset.tab)));
document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.go)));
loginForm.hidden = false;
signupForm.hidden = true;

const ERRORS = {
  'auth/email-already-in-use': '이미 가입된 이메일입니다. 로그인 탭에서 로그인하세요.',
  'auth/invalid-email': '이메일 형식이 올바르지 않습니다.',
  'auth/weak-password': '비밀번호는 6자 이상이어야 합니다.',
  'auth/invalid-credential': '이메일 또는 비밀번호가 맞지 않습니다.',
  'auth/user-not-found': '가입되지 않은 이메일입니다.',
  'auth/wrong-password': '비밀번호가 맞지 않습니다.',
  'auth/too-many-requests': '시도가 너무 많습니다. 잠시 후 다시 시도하세요.',
  'auth/network-request-failed': '네트워크에 연결할 수 없습니다. 연결 상태를 확인하세요.',
};
const errText = (e) => ERRORS[e.code] || `오류: ${e.message}`;

function setBusy(form, busy) {
  form.querySelector('button[type=submit]').disabled = busy;
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  msg.textContent = '';
  setBusy(loginForm, true);
  try {
    await signIn(
      document.getElementById('loginEmail').value.trim(),
      document.getElementById('loginPw').value,
    );
    location.replace('index.html');
  } catch (err) {
    msg.textContent = errText(err);
  } finally {
    setBusy(loginForm, false);
  }
});

signupForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  msg.textContent = '';
  const name = document.getElementById('signupName').value.trim();
  const email = document.getElementById('signupEmail').value.trim();
  const pw = document.getElementById('signupPw').value;
  const pw2 = document.getElementById('signupPw2').value;

  if (!name) { msg.textContent = '이름을 입력하세요.'; return; }
  if (pw !== pw2) { msg.textContent = '비밀번호 확인이 일치하지 않습니다.'; return; }

  setBusy(signupForm, true);
  try {
    await signUp(name, email, pw);
    location.replace('index.html');
  } catch (err) {
    msg.textContent = errText(err);
  } finally {
    setBusy(signupForm, false);
  }
});
