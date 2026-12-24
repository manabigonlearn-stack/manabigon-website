(() => {
  const byId = id => document.getElementById(id);
  const form = byId('credentials');
  const submit = byId('submitAccount');
  const status = byId('accountStatus');
  const nextPage = byId('continueAccount').getAttribute('href');
  const callback = new URL(location.pathname, location.origin).href;
  const fragment = new URLSearchParams(location.hash.slice(1));
  const verifying = fragment.get('type') === 'signup';
  const invalidLink = fragment.has('error') || new URLSearchParams(location.search).has('error');
  let mode = 'login', busy = false, recovering = fragment.get('type') === 'recovery';
  let client, guard;
  const labels = {login:'Masuk', signup:'Daftar akun', forgot:'Kirim tautan pemulihan', recover:'Simpan kata sandi baru'};
  function render(next, session) {
    mode = next;
    const member = next === 'member';
    form.hidden = member;
    byId('signedIn').hidden = !member;
    byId('modes').hidden = member || next === 'recover';
    byId('emailRow').hidden = next === 'recover';
    byId('email').disabled = next === 'recover';
    byId('passRow').hidden = next === 'forgot';
    byId('pass').disabled = next === 'forgot';
    byId('pass').minLength = ['signup','recover'].includes(next) ? 8 : 1;
    byId('pass').autocomplete = next === 'login' ? 'current-password' : 'new-password';
    byId('confirmRow').hidden = !['signup','recover'].includes(next);
    byId('confirmPass').disabled = byId('confirmRow').hidden;
    byId('forgot').hidden = next !== 'login';
    byId('pass').value = byId('confirmPass').value = '';
    byId('showRow').hidden = next === 'forgot';
    byId('showPass').checked = false;
    byId('pass').type = byId('confirmPass').type = 'password';
    document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(next === b.dataset.mode)));
    submit.textContent = labels[next] || 'Masuk';
    if (member) byId('userEmail').textContent = session.user.email;
  }
  function lock(value) {
    busy = value;
    document.querySelectorAll('button').forEach(b => b.disabled = value);
  }
  function errorMessage(err) {
    return ({invalid_credentials:'Email atau kata sandi salah.',email_not_confirmed:'Verifikasi email terlebih dahulu.',weak_password:'Gunakan kata sandi yang lebih kuat.',over_email_send_rate_limit:'Tunggu sebentar sebelum meminta email lagi.'})[err?.code] || 'Permintaan belum berhasil. Periksa data dan koneksi, lalu coba lagi.';
  }
  for (const button of document.querySelectorAll('[data-mode]')) button.onclick = () => {status.textContent='';render(button.dataset.mode)};
  byId('forgot').onclick = () => {render('forgot');status.textContent='Masukkan email akun untuk menerima tautan pemulihan.'};
  byId('showPass').onchange = e => {byId('pass').type = byId('confirmPass').type = e.target.checked ? 'text' : 'password'};
  render(new URLSearchParams(location.search).get('mode') === 'daftar' ? 'signup' : 'login');
  lock(true);
  if (!window.supabase) {status.textContent='Layanan akun belum termuat. Muat ulang halaman.';return}
  client = window.supabase.createClient('https://fsmkqbctsmjuxmegsutt.supabase.co','sb_publishable_WiQ1L5L9kie0zQR7HBfsCg_n4dvOkHI');
  guard=window.ManabigonSingleSession(client,{onTakeover:()=>{render('login');status.textContent='Sesi ini dinonaktifkan karena login di browser atau perangkat lain.'}});
  guard.start();
  client.auth.onAuthStateChange((event,session) => {
    setTimeout(async()=>{try{
    if (event === 'PASSWORD_RECOVERY') {recovering=true;guard.reset()}
    if (event === 'INITIAL_SESSION') {
      lock(false);
      if (invalidLink) status.textContent='Tautan email sudah tidak berlaku. Silakan minta tautan baru.';
    }
    if (session && recovering && ['PASSWORD_RECOVERY','INITIAL_SESSION','SIGNED_IN'].includes(event)) {render('recover');return}
    if (busy || event === 'TOKEN_REFRESHED') return;
    if (session && ['INITIAL_SESSION','SIGNED_IN'].includes(event)) {
      if(!await guard.activate(session))return;
      if (verifying && !invalidLink) location.replace(nextPage);
      else render('member',session);
    } else if (event === 'SIGNED_OUT') {
      const {data}=await client.auth.getSession();if(!data?.session){guard.reset();render('login')}
    }
    }catch(err){status.textContent=errorMessage(err)}},0);
  });
  form.onsubmit = async e => {
    e.preventDefault();
    if (busy) return;
    const email=byId('email').value.trim(), password=byId('pass').value;
    if (!byId('confirmPass').disabled && password !== byId('confirmPass').value) {status.textContent='Kedua kata sandi harus sama.';return}
    lock(true);status.textContent='Memproses…';
    try {
      if (mode === 'login') {
        const {data,error} = await client.auth.signInWithPassword({email,password});
        if (error) throw error;
        if(await guard.activate(data.session))location.replace(nextPage);
      } else if (mode === 'signup') {
        const {data,error} = await client.auth.signUp({email,password,options:{emailRedirectTo:callback}});
        if (error) throw error;
        if (data.session) {if(await guard.activate(data.session))location.replace(nextPage)}
        else {render('login');status.textContent='Periksa email untuk verifikasi akun, lalu masuk.'}
      } else if (mode === 'forgot') {
        const {error} = await client.auth.resetPasswordForEmail(email,{redirectTo:callback});
        if (error) throw error;
        render('login');status.textContent='Jika email terdaftar, tautan pemulihan akan dikirim.';
      } else if (mode === 'recover') {
        const {error} = await client.auth.updateUser({password});if (error) throw error;
        recovering=false;
        const out=await client.auth.signOut({scope:'local'});if(out.error)throw out.error;
        render('login');status.textContent='Kata sandi diperbarui. Silakan masuk kembali.';
      }
    } catch (err) {status.textContent=errorMessage(err)} finally {lock(false)}
  };
  byId('logout').onclick=async()=>{
    lock(true);
    try {const {error}=await client.auth.signOut({scope:'local'});if(error)throw error;render('login');status.textContent='Anda sudah keluar.'}
    catch(err){status.textContent=errorMessage(err)}finally{lock(false)}
  };
})();
