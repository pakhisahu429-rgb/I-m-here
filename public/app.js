const $=s=>document.querySelector(s);const wishes=["May this year bring gentle days, brave moments and countless reasons to smile. 💗","You deserve kindness, peace and every opportunity to become who you dream of being. 🌷","Today is yours. Celebrate how far you've come and how much more is waiting for you. ✨","Keep your heart soft and your dreams bold. Happy Birthday, Khushboo! 🎂","May you always find courage when things are hard and joy in little things. 🦋"];
async function api(url,body){let r=await fetch(url,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});let d=await r.json();if(!r.ok)throw Error(d.error||'Request failed');return d}
$('#loginForm').onsubmit=async e=>{e.preventDefault();try{let d=await api('/api/login',{password:$('#password').value});$('#login').hidden=true;$('#app').hidden=false;$('#hello').textContent=d.role==='admin'?'Admin space ♡':'Hello, Khushboo ♡';$('#admin').hidden=d.role!=='admin';if(d.role==='user'&&d.birthdayMode){let n=+(localStorage.getItem('birthdayLoginCount')||0);$('#birthday').hidden=false;$('#wish').textContent=wishes[n%wishes.length];localStorage.setItem('birthdayLoginCount',n+1)}}catch(e){$('#loginError').textContent=e.message}};
$('#logout').onclick=async()=>{await api('/api/logout',{});location.reload()};
function bubble(t,c){let x=document.createElement('div');x.className='bubble '+c;x.textContent=t;$('#messages').append(x);x.scrollIntoView({behavior:'smooth'})}
let selectedImage=null;
$('#photoInput').onchange=async e=>{
 const file=e.target.files?.[0]; if(!file)return;
 if(file.size>5*1024*1024){alert('Photo 5 MB se chhoti honi chahiye.');e.target.value='';return}
 if(!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)){alert('JPG, PNG, WEBP ya GIF photo select karo.');e.target.value='';return}
 const reader=new FileReader();
 reader.onload=()=>{selectedImage=reader.result;$('#previewImage').src=selectedImage;$('#photoPreview').hidden=false};
 reader.readAsDataURL(file);
};
$('#removePhoto').onclick=()=>{selectedImage=null;$('#photoInput').value='';$('#previewImage').removeAttribute('src');$('#photoPreview').hidden=true};
async function send(t,image){
 bubble(t||'Please solve the question in this photo.','user');
 if(image){let im=document.createElement('img');im.src=image;im.className='sent-photo';im.alt='Uploaded question';$('#messages').append(im)}
 let w=document.createElement('div');w.className='bubble bot';w.textContent='Photo dekh kar samajh raha hoon…';$('#messages').append(w);
 try{w.textContent=(await api('/api/chat',{message:t||'Please read this photo and solve/explain the question step by step in simple language.',image})).answer}
 catch(e){w.textContent=e.message}
}
$('#chatForm').onsubmit=e=>{e.preventDefault();let t=$('#message').value.trim(),img=selectedImage;if(t||img){$('#message').value='';selectedImage=null;$('#photoInput').value='';$('#photoPreview').hidden=true;send(t,img)}};

document.querySelectorAll('.tile').forEach(b=>b.onclick=()=>{$('#message').value=b.dataset.prompt;$('#message').focus()});
$('#passwordForm').onsubmit=async e=>{e.preventDefault();try{await api('/api/admin/password',{role:$('#account').value,newPassword:$('#newPassword').value});$('#adminMsg').textContent='Password updated.';$('#newPassword').value=''}catch(x){$('#adminMsg').textContent=x.message}};
