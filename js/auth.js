// ============================================================
// FIREBASE AUTH — real Email/Password login for the owner.
//
// Replaces auth-mock.js. The login screen + #jigsawRoot markup still
// live in index.html; this file wires them to Firebase Auth:
//   • onAuthStateChanged is the single source of truth. Signed in →
//     hydrate the Firestore cache (now that Security Rules will allow
//     it) then enter the app. Signed out → show the login screen.
//   • Login form  → signInWithEmailAndPassword.
//   • Logout btns → signOut.
//
// Enable Email/Password in the Firebase console (Authentication →
// Sign-in method) and create the owner account there.
//
// Fallback: if Firebase Auth isn't available (init failed), we drop
// straight into the app on localStorage so nothing is bricked.
// ============================================================
import {
  signInWithEmailAndPassword, onAuthStateChanged, signOut
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";

function enterApp(email){
  const loginScreen = document.getElementById('loginScreen');
  const jigsawRoot = document.getElementById('jigsawRoot');
  if(loginScreen) loginScreen.style.display = 'none';
  if(jigsawRoot) jigsawRoot.style.display = 'block';
  document.body.classList.add('jigsaw-theme');

  const who = document.getElementById('jigsawLoggedInAs');
  if(who) who.textContent = email || '';
  window.currentUser = { email: email || '' };

  // Signal app.js that it's safe to render (authReadyPromise).
  window.dispatchEvent(new Event('app-authenticated'));
  if(typeof window.onJigsawRootShown === 'function') window.onJigsawRootShown();
}

function showLogin(){
  const loginScreen = document.getElementById('loginScreen');
  const jigsawRoot = document.getElementById('jigsawRoot');
  if(loginScreen) loginScreen.style.display = 'flex';
  if(jigsawRoot) jigsawRoot.style.display = 'none';
  document.body.classList.remove('jigsaw-theme');
}

// Friendly messages for the common Firebase Auth error codes.
function authErrorMessage(code){
  switch(code){
    case 'auth/invalid-email':        return 'อีเมลไม่ถูกต้องค่ะ';
    case 'auth/user-disabled':        return 'บัญชีนี้ถูกระงับการใช้งาน';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':   return 'อีเมลหรือรหัสผ่านไม่ถูกต้องค่ะ';
    case 'auth/too-many-requests':    return 'ลองผิดหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่';
    case 'auth/network-request-failed':return 'เชื่อมต่อเครือข่ายไม่ได้ ลองใหม่อีกครั้งค่ะ';
    default:                          return 'เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่ค่ะ';
  }
}

function initAuth(){
  const auth = window.firebaseAuth;
  const loginForm = document.getElementById('loginForm');
  const loginEmail = document.getElementById('loginEmail');
  const loginPassword = document.getElementById('loginPassword');
  const loginError = document.getElementById('loginError');
  const showErr = (msg)=>{ if(loginError){ loginError.textContent = msg; loginError.style.display = 'block'; } };

  // No Firebase Auth (init failed) → run on localStorage, enter directly.
  if(!auth){
    console.warn('Firebase Auth unavailable — entering on localStorage fallback');
    if(window.__hydrateStore) window.__hydrateStore();
    enterApp('');
    return;
  }

  // Single source of truth for auth state.
  onAuthStateChanged(auth, async (user)=>{
    if(user){
      if(window.__hydrateStore) await window.__hydrateStore();   // load cache once allowed
      enterApp(user.email || '');
    }else{
      showLogin();
    }
  });

  if(loginForm){
    loginForm.addEventListener('submit', async (e)=>{
      e.preventDefault();
      if(loginError) loginError.style.display = 'none';
      const email = loginEmail ? loginEmail.value.trim() : '';
      const password = loginPassword ? loginPassword.value : '';
      if(!email || !password){ showErr('กรุณากรอก Email และ Password ให้ครบค่ะ'); return; }
      const submitBtn = loginForm.querySelector('[type="submit"]');
      if(submitBtn) submitBtn.disabled = true;
      try{
        await signInWithEmailAndPassword(auth, email, password);
        // onAuthStateChanged handles entering the app.
        if(loginPassword) loginPassword.value = '';
      }catch(err){
        showErr(authErrorMessage(err && err.code));
      }finally{
        if(submitBtn) submitBtn.disabled = false;
      }
    });
  }

  document.querySelectorAll('.logout-btn').forEach(btn=>{
    btn.addEventListener('click', async ()=>{
      try{ await signOut(auth); }catch(e){ console.error('signOut failed', e); }
    });
  });
}

if(document.readyState === 'loading'){
  document.addEventListener('DOMContentLoaded', initAuth);
}else{
  initAuth();
}
