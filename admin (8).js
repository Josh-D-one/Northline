/* Northline admin: sign-in, Firestore data and the dashboard. */
import {initializeApp} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {getAuth,onAuthStateChanged,signInWithEmailAndPassword,signOut,sendPasswordResetEmail} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {getFirestore,collection,doc,getDoc,getDocs,setDoc,addDoc,updateDoc,deleteDoc,query,where,limit,onSnapshot,serverTimestamp} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import {firebaseConfig,DATA,IMAGE,STOREFRONT_URL} from "./config.js";

var $=function(i){return document.getElementById(i)};
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return "&#"+c.charCodeAt(0)+";"})}
var tt;function toast(m){var t=$("toast");t.textContent=m;t.classList.add("on");clearTimeout(tt);tt=setTimeout(function(){t.classList.remove("on")},2400)}
function view(v){["boot","login","app"].forEach(function(k){$(k).hidden=k!==v})}
function fail(er){console.error(er);toast(er&&er.code=="permission-denied"?"No permission for that. Check your Firestore rules.":"Something went wrong. Check your connection and try again.")}

/* numbered accordion steps */
document.querySelectorAll(".acc").forEach(function(a,i){var b=a.innerHTML,o=a.classList.contains("open");
  a.innerHTML="<h2><button class='ah' aria-expanded='"+o+"' aria-controls='"+a.id+"b'><span class='num' id='n"+(i+1)+"'>"+(i+1)+"</span><span class='at'>"+a.dataset.t+"</span><span class='as' id='sum"+(i+1)+"'></span><svg class='cv2' viewBox='0 0 24 24'><path d='M6 9l6 6 6-6'/></svg></button></h2><div class='ab' id='"+a.id+"b'><div class='abi'>"+b+"</div></div>"});
var I={home:"M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",layers:"M12 3l9 5-9 5-9-5zM3 13l9 5 9-5",tag:"M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8zM7.5 7.5h.01",grid:"M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z",store:"M3 9l1.5-5h15L21 9M4 9v11h16V9M9 20v-6h6v6M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0",ext:"M14 3h7v7M10 14L21 3M21 14v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h6",sett:"M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M14 4v4M8 10v4M16 16v4",moon:"M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z",plus:"M12 5v14M5 12h14",cam:"M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",clock:"M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",hang:"M12 6a2 2 0 1 1 2 2c0 1-2 1.5-2 3l9 5.5a1 1 0 0 1-.5 1.8h-17a1 1 0 0 1-.5-1.8L12 11",out:"M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"};
function ic(k){return "<svg viewBox='0 0 24 24'><path d='"+I[k]+"'/></svg>"}
document.querySelectorAll("[data-i]").forEach(function(e){e.insertAdjacentHTML("afterbegin",ic(e.dataset.i))});

/* state */
var app,auth,db,BID=null,U=null,unsubs=[],loginMsg="";
var P=[],CD=[],BZ={},L={},F="All",Q="",ED=null,PEND=null,UPID=null,lastE=null;
var PF=DATA.product,B=DATA.business;
function byId(id){return P.filter(function(x){return x.id===id})[0]}
function st(x){return !x.u?"Draft":!x.a?"Sold out":"Live"}
function sc(s){return s=="Live"?"live":s=="Draft"?"draft":"out"}
function pr(f){return function(x){return f=="All"||(f=="Needs photo"?!x.h:st(x)==f)}}
function toP(d){var x=d.data(),t=x.createdAt===null?Math.floor(Date.now()/1000):(x.createdAt&&x.createdAt.seconds)||0;
  return {id:d.id,n:x[PF.name]||"Untitled",c:x[PF.category]||"",p:+x[PF.price]||0,a:x[PF.available]!==false,u:!!x[PF.published],img:x[PF.image]||"",h:!!x[PF.image],t:t}}
function upd(x,d){return updateDoc(doc(db,DATA.products,x.id),d)}
function allCats(){var m={},o=[];CD.forEach(function(c){m[c.name]={name:c.name,id:c.id};o.push(m[c.name])});P.forEach(function(x){if(x.c&&!m[x.c]){m[x.c]={name:x.c,id:null};o.push(m[x.c])}});return o.sort(function(a,b){return a.name.localeCompare(b.name)})}

/* sign-in */
var CONFIGURED=firebaseConfig.apiKey.indexOf("PASTE")!==0&&firebaseConfig.appId.indexOf("PASTE")!==0;
function lerr(m){$("lerr").textContent=m||""}
function friendly(c){return {"auth/invalid-credential":"That email or password isn\u2019t right.","auth/wrong-password":"That email or password isn\u2019t right.","auth/user-not-found":"That email or password isn\u2019t right.","auth/invalid-email":"Enter a valid email address.","auth/too-many-requests":"Too many attempts. Wait a few minutes and try again.","auth/network-request-failed":"No connection. Check your internet and try again.","auth/user-disabled":"This account has been turned off.","auth/operation-not-allowed":"Email and password sign-in isn\u2019t turned on in Firebase yet.","auth/invalid-api-key":"The API key in config.js isn\u2019t valid.","auth/api-key-not-valid.-please-pass-a-valid-api-key.":"The API key in config.js isn\u2019t valid.","auth/app-not-authorized":"This app isn\u2019t allowed to use that API key."}[c]||""}
$("pv").onclick=function(){var h=$("pw").type==="password";$("pw").type=h?"text":"password";this.textContent=h?"Hide":"Show";this.setAttribute("aria-pressed",h)};
if(!CONFIGURED){view("login");$("lcfg").hidden=false;$("lb").disabled=true}
else{
  app=initializeApp(firebaseConfig);auth=getAuth(app);db=getFirestore(app);
  $("lf").onsubmit=function(e){e.preventDefault();var em=$("em").value.trim(),pw=$("pw").value;if(!em||!pw){lerr("Enter your email and password.");return}
    var b=$("lb");lerr("");b.disabled=true;b.textContent="Signing in\u2026";
    signInWithEmailAndPassword(auth,em,pw).catch(function(er){lerr(friendly(er.code)||"Couldn\u2019t sign in ("+(er.code||"unknown error")+").")}).finally(function(){b.disabled=false;b.textContent="Sign in"})};
  $("lfg").onclick=function(){var em=$("em").value.trim();if(!em){lerr("Type your email above, then tap Forgot your password.");$("em").focus();return}
    sendPasswordResetEmail(auth,em).then(function(){lerr("");toast("If that email has an account, a reset link is on its way.")}).catch(function(er){lerr(friendly(er.code)||"Couldn\u2019t send the link. Try again.")})};
  onAuthStateChanged(auth,function(u){
    unsubs.forEach(function(f){f()});unsubs=[];
    if(!u){U=null;BID=null;view("login");if(loginMsg){lerr(loginMsg);loginMsg=""}return}
    U=u;view("boot");
    findBusiness(u).then(function(id){
      if(!id){loginMsg="This account isn\u2019t linked to a business yet. Ask the shop owner to add you.";return signOut(auth)}
      BID=id;startApp()
    }).catch(function(er){console.error(er);loginMsg="Signed in, but couldn\u2019t load your account ("+(er.code||"error")+"). Check your Firestore rules and connection.";return signOut(auth)})
  })}
function bizId(x){return x[DATA.membershipBusinessField]||x.businessId||x.business_id||null}
function findBusiness(u){return getDoc(doc(db,DATA.memberships,u.uid)).then(function(s){
  if(s.exists())return bizId(s.data());
  return getDocs(query(collection(db,DATA.memberships),where("uid","==",u.uid),limit(1))).then(function(q){return q.empty?null:bizId(q.docs[0].data())}).catch(function(){return null})})}
$("out").onclick=function(e){e.stopPropagation();signOut(auth)};

/* live data */
function startApp(){
  view("app");cw();if(document.fonts)document.fonts.ready.then(cw);
  var em=U.email||"Signed in";$("av").textContent=em.charAt(0).toUpperCase();$("who").textContent=em;$("vs").href=STOREFRONT_URL;
  L={};P=[];CD=[];BZ={};F="All";Q="";$("os").value="";
  var w=where(DATA.tenantField,"==",BID);
  unsubs.push(onSnapshot(query(collection(db,DATA.products),w),function(s){P=s.docs.map(toP).sort(function(a,b){return b.t-a.t||a.n.localeCompare(b.n)});L.p=1;refresh()},fail));
  unsubs.push(onSnapshot(query(collection(db,DATA.categories),w),function(s){CD=s.docs.map(function(d){return {id:d.id,name:d.data()[DATA.categoryName]||""}}).filter(function(c){return c.name});L.c=1;refresh()},fail));
  getDoc(doc(db,DATA.businesses,BID)).then(function(s){BZ=s.exists()?s.data():{};fillBiz();L.b=1;refresh()}).catch(fail);
  refresh();
}
function refresh(){
  var a=document.activeElement,k=a&&a.dataset&&a.dataset.k&&a.closest("#rows")?a.dataset.k+"|"+a.dataset.id:null;
  pills();rows();sync();
  if(k){var p=k.split("|"),el=$("rows").querySelector("[data-k='"+p[0]+"'][data-id='"+p[1]+"']");if(el)el.focus()}
  if(ED)edPhoto();
  if(PEND&&byId(PEND)){var id=PEND;PEND=null;openEd(id)}}

/* products */
function pills(){var h="";["All","Live","Draft","Sold out","Needs photo"].forEach(function(f){h+="<button class='chip' aria-pressed='"+(f==F)+"' data-f='"+f+"'>"+f+" <span>"+P.filter(pr(f)).length+"</span></button>"});$("chips").innerHTML=h}
function th(x){return x.h?"<span class='th'>"+(x.img?"<img alt='' src='"+esc(x.img)+"'>":ic("hang"))+"</span>":"<button class='th no' data-up='"+x.id+"' aria-label='Upload a photo for "+esc(x.n)+"' title='Upload photo'>"+ic("cam")+"</button>"}
function rows(){var h="",n=0,e=$("oempty");
  if(!L.p){$("rows").innerHTML="";e.textContent="Loading products\u2026";e.hidden=false;return}
  P.forEach(function(x){if(!pr(F)(x))return;if(Q&&(x.n+" "+x.c).toLowerCase().indexOf(Q)<0)return;n++;var s=st(x);
    h+="<tr><td><div class='pc'>"+th(x)+"<div><button class='pn' data-edit='"+x.id+"'>"+esc(x.n)+"</button><small>"+esc(x.c||"No category")+"</small></div></div></td><td class='r'>"+DATA.currency+x.p.toLocaleString("en-US")+"</td>"+
    "<td><input type='checkbox' class='tg' data-k='a' data-id='"+x.id+"' aria-label='Available: "+esc(x.n)+"'"+(x.a?" checked":"")+"></td>"+
    "<td><input type='checkbox' class='tg' data-k='u' data-id='"+x.id+"' aria-label='Published: "+esc(x.n)+"'"+(x.u?" checked":"")+"></td>"+
    "<td><span class='st "+sc(s)+"'>"+s+"</span></td></tr>"});
  $("rows").innerHTML=h;e.textContent=P.length?"No products match. Clear the search or pick another filter.":"No products yet. Use Add product at the top to create your first one.";e.hidden=n>0}
$("chips").onclick=function(e){var b=e.target.closest("[data-f]");if(b){F=b.dataset.f;pills();rows()}};
$("os").oninput=function(e){Q=e.target.value.toLowerCase();rows()};
$("rows").onchange=function(e){var t=e.target;if(!t.dataset.k)return;var x=byId(t.dataset.id);if(!x)return;var d={};d[t.dataset.k=="a"?PF.available:PF.published]=t.checked;d.updatedAt=serverTimestamp();
  upd(x,d).catch(function(er){t.checked=!t.checked;fail(er)})};
$("rows").onclick=function(e){var u=e.target.closest("[data-up]"),ed=e.target.closest("[data-edit]");if(u){UPID=u.dataset.up;$("file").click()}else if(ed)openEd(ed.dataset.edit)};
function setF(f){F=f;Q="";$("os").value="";pills();rows();openAcc("s2",true)}
function addP(){var d={};d[DATA.tenantField]=BID;d[PF.name]="New product";d[PF.category]=allCats().length?allCats()[0].name:"";d[PF.price]=0;d[PF.available]=true;d[PF.published]=false;d[PF.image]="";d.createdAt=serverTimestamp();
  addDoc(collection(db,DATA.products),d).then(function(r){PEND=r.id;setF("Draft");refresh()}).catch(fail)}
$("add").onclick=addP;

/* photos: shrink in the browser, save on the product */
function shrink(file){return new Promise(function(res,rej){var r=new FileReader();r.onerror=rej;r.onload=function(){var im=new Image();im.onerror=rej;im.onload=function(){
  var s=Math.min(1,IMAGE.maxSide/Math.max(im.width,im.height)),c=document.createElement("canvas");c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);
  c.getContext("2d").drawImage(im,0,0,c.width,c.height);res(c.toDataURL("image/jpeg",IMAGE.quality))};im.src=r.result};r.readAsDataURL(file)})}
$("file").onchange=function(e){var f=e.target.files[0],x=byId(UPID);e.target.value="";if(!f||!x)return;toast("Adding photo\u2026");
  shrink(f).then(function(url){if(url.length>900000){toast("That photo is too big. Try a smaller one.");return}var d={};d[PF.image]=url;d.updatedAt=serverTimestamp();return upd(x,d).then(function(){toast("Photo added to "+x.n)})}).catch(function(er){fail(er)})};

/* product editor */
function curEd(){return ED?byId(ED):null}
function edPhoto(){var x=curEd();if(!x)return;$("eph").innerHTML=x.img?"<img alt='' src='"+esc(x.img)+"'>":ic("hang");$("edrm").hidden=!x.img;$("edph").textContent=x.img?"Replace photo":"Choose photo"}
function openEd(id){var x=byId(id);if(!x)return;ED=id;lastE=document.activeElement;$("edt").textContent=x.n;$("e1").value=x.n;$("e3").value=x.p||"";
  var cs=allCats().map(function(c){return c.name});if(x.c&&cs.indexOf(x.c)<0)cs.push(x.c);
  $("e2").innerHTML="<option value=''>No category</option>"+cs.map(function(c){return "<option"+(c==x.c?" selected":"")+">"+esc(c)+"</option>"}).join("");
  edPhoto();$("edd").textContent="Delete";$("edd").dataset.arm="";$("ed").hidden=false;$("e1").focus()}
function closeEd(){ED=null;$("ed").hidden=true;if(lastE&&lastE.focus)lastE.focus()}
$("edx").onclick=closeEd;$("ed").onclick=function(e){if(e.target===$("ed"))closeEd()};
$("edph").onclick=function(){UPID=ED;$("file").click()};
$("edrm").onclick=function(){var x=curEd();if(!x)return;var d={};d[PF.image]="";upd(x,d).then(function(){toast("Photo removed")}).catch(fail)};
$("eds").onclick=function(){var x=curEd(),n=$("e1").value.trim();if(!x)return;if(!n){toast("Give the product a name");return}
  var d={};d[PF.name]=n;d[PF.category]=$("e2").value;d[PF.price]=Number(String($("e3").value).replace(/[^0-9.]/g,""))||0;d.updatedAt=serverTimestamp();
  upd(x,d).then(function(){closeEd();toast("Saved \u201c"+n+"\u201d")}).catch(fail)};
$("edd").onclick=function(){var b=this,x=curEd();if(!x)return;
  if(!b.dataset.arm){b.dataset.arm="1";b.textContent="Tap again to delete";setTimeout(function(){b.dataset.arm="";b.textContent="Delete"},3000);return}
  deleteDoc(doc(db,DATA.products,x.id)).then(function(){closeEd();toast("Product deleted")}).catch(fail)};

/* categories and business info */
function cats(){var l=allCats();$("cats").innerHTML=l.length?l.map(function(c){var n=P.filter(function(x){return x.c==c.name}).length;
  return "<li><b>"+esc(c.name)+"</b><span>"+n+(n==1?" product":" products")+(c.id&&!n?" <button class='lk' data-rm='"+c.id+"'>Remove</button>":"")+"</span></li>"}).join(""):"<li><span>No categories yet. Add your first one below.</span></li>"}
$("cats").onclick=function(e){var b=e.target.closest("[data-rm]");if(b)deleteDoc(doc(db,DATA.categories,b.dataset.rm)).then(function(){toast("Category removed")}).catch(fail)};
$("cadd").onclick=function(){var v=$("cin").value.trim();if(!v)return;
  if(allCats().some(function(c){return c.name.toLowerCase()==v.toLowerCase()})){toast("That category already exists");return}
  var d={};d[DATA.categoryName]=v;d[DATA.tenantField]=BID;d.createdAt=serverTimestamp();
  addDoc(collection(db,DATA.categories),d).then(function(){$("cin").value="";toast("Category added")}).catch(fail)};
$("cin").onkeydown=function(e){if(e.key==="Enter")$("cadd").click()};
function fillBiz(){$("f1").value=BZ[B.name]||"";$("f2").value=BZ[B.whatsapp]||"";$("f3").value=BZ[B.address]||"";$("f4").value=BZ[B.hoursWeek]||"";$("f5").value=BZ[B.hoursSunday]||"";
  var n=BZ[B.name]||"Admin";$("bn").textContent=n;$("mk").textContent=n.charAt(0).toUpperCase()}
function hoursMissing(){return !BZ[B.hoursWeek]||!BZ[B.hoursSunday]}
$("save").onclick=function(){var w=$("f2").value.trim();if(w&&w.replace(/\D/g,"").length<8){toast("Check the WhatsApp number");return}
  var d={};d[B.name]=$("f1").value.trim();d[B.whatsapp]=w;d[B.address]=$("f3").value.trim();d[B.hoursWeek]=$("f4").value.trim();d[B.hoursSunday]=$("f5").value.trim();d.updatedAt=serverTimestamp();
  setDoc(doc(db,DATA.businesses,BID),d,{merge:true}).then(function(){for(var k in d)if(k!=="updatedAt")BZ[k]=d[k];fillBiz();sync();$("sv").textContent="Saved just now";toast("Saved. The storefront shows your latest details.")}).catch(fail)};

/* accordions */
function openAcc(id,sc){var a=$(id);a.classList.add("open");a.querySelector(".ah").setAttribute("aria-expanded","true");if(sc)setTimeout(function(){a.scrollIntoView({behavior:"smooth",block:"start"})},130)}
document.querySelectorAll(".ah").forEach(function(b){b.onclick=function(){var o=b.closest(".acc").classList.toggle("open");b.setAttribute("aria-expanded",o)}});

/* status, badges and the five summaries */
function sum(id,t,c){var e=$(id);e.textContent=t;e.className="as "+c}
function sync(){
  var np=P.filter(function(x){return !x.h}),dr=P.filter(function(x){return !x.u}),so=P.filter(function(x){return x.u&&!x.a}),hm=L.b?hoursMissing():false;
  function names(a){return a.map(function(x){return x.n}).join(", ")}
  function row(id,done,t,sm){var a=$(id);a.classList.toggle("done",done);a.querySelector("i").className="dot "+(done?"ok":a.dataset.d);a.querySelector("b").textContent=t;a.querySelector("small").textContent=sm;a.querySelector("button").hidden=done}
  row("a-photo",!np.length,np.length?(np.length==1?"Add a photo to 1 product":"Add photos to "+np.length+" products"):"Every product has a photo",np.length?names(np):"Shoppers see a picture for each item");
  row("a-draft",!dr.length,dr.length?(dr.length==1?"Finish or publish 1 draft":"Finish or publish "+dr.length+" drafts"):"No drafts waiting",dr.length?names(dr):"Everything is either live or hidden on purpose");
  row("a-out",!so.length,so.length?so.length+" sold-out "+(so.length==1?"item is":"items are")+" still showing":"No sold-out items showing",so.length?"Mark back in stock or hide: "+names(so):"The storefront only shows what you can sell");
  row("a-hours",!hm,hm?"Add your opening hours":"Opening hours are set",hm?"Shoppers see these in the Visit section of the storefront":"The storefront shows your latest hours");
  var t=(np.length?1:0)+(dr.length?1:0)+(so.length?1:0)+(hm?1:0),cat=(np.length?1:0)+(dr.length?1:0)+(so.length?1:0),live=P.filter(pr("Live")).length;
  var att=P.filter(function(x){return !x.h||!x.u||!x.a}).length;
  sum("sum1",t?t+" to do":"All clear",t?"todo":"ok");
  sum("sum2",att?att+" to review":live+" live",att?"todo":"ok");
  sum("sum3",allCats().length+" categories","");
  sum("sum4",hm?"Hours need adding":"Up to date",hm?"todo":"ok");
  sum("sum5",live+" live","");
  [["n1",t],["n2",att],["n4",hm?1:0]].forEach(function(x){var e=$(x[0]),k=+x[0].slice(1);e.textContent=x[1]?k:"\u2713";e.classList.toggle("ok",!x[1])});
  [["ng-cat",cat],["np",cat],["ng-shop",hm?1:0],["nbz",hm?1:0]].forEach(function(x){$(x[0]).textContent=x[1];$(x[0]).hidden=!x[1]});
  $("big").textContent=live;
  $("stats").innerHTML=[["Sold out",so.length],["Drafts",dr.length],["Missing photos",np.length],["Categories",allCats().length]].map(function(x){return "<div><dt>"+x[0]+"</dt><dd>"+x[1]+"</dd></div>"}).join("");
  cats();
}
$("b-photo").onclick=function(){setF("Needs photo")};$("b-draft").onclick=function(){setF("Draft")};$("b-out").onclick=function(){setF("Sold out")};
$("b-hours").onclick=function(){openAcc("s4",true);setTimeout(function(){$("f4").focus({preventScroll:true})},500)};

/* left rail */
var rail=$("rail");
function closeFly(){document.querySelectorAll(".grp.fly").forEach(function(g){g.classList.remove("fly")})}
$("tog").onclick=function(e){e.stopPropagation();var o=rail.classList.toggle("open");this.setAttribute("aria-expanded",o);this.setAttribute("aria-label",o?"Collapse menu":"Expand menu");closeFly()};
document.querySelectorAll(".gh").forEach(function(h){h.onclick=function(e){e.stopPropagation();var g=h.parentNode;
  if(rail.classList.contains("open")){h.setAttribute("aria-expanded",g.classList.toggle("open"))}
  else{var was=g.classList.contains("fly");closeFly();if(!was)g.classList.add("fly")}}});
document.addEventListener("click",closeFly);
document.querySelectorAll("[data-go]").forEach(function(a){a.onclick=function(e){e.stopPropagation();closeFly();
  document.querySelectorAll(".rail .ni").forEach(function(x){x.removeAttribute("aria-current")});a.setAttribute("aria-current","page");
  var g=a.dataset.go;if(g==="top")scrollTo({top:0,behavior:"smooth"});else if(g)openAcc(g,true);else toast(a.getAttribute("aria-label")+" isn\u2019t part of this version yet")}});

/* command palette */
var pal=$("pal"),pq=$("pq"),pl=$("pl"),pi=0,cl=[],lastF=null;
function cmds(q){
  var A=[["Actions","Add product","plus","",addP],["Actions","Review products missing photos","cam","Step 2",function(){setF("Needs photo")}],["Actions","Review drafts","tag","Step 2",function(){setF("Draft")}],["Actions","Edit opening hours","clock","Step 4",function(){$("b-hours").click()}],["Actions","Add a category","grid","Step 3",function(){openAcc("s3",true);setTimeout(function(){$("cin").focus({preventScroll:true})},500)}],["Actions","Switch theme","moon","",function(){$("theme").click()}],["Actions","Sign out","out","",function(){signOut(auth)}],
    ["Jump to","Manage products","tag","Step 2",function(){openAcc("s2",true)}],["Jump to","Organise categories","grid","Step 3",function(){openAcc("s3",true)}],["Jump to","Business info","clock","Step 4",function(){openAcc("s4",true)}],["Jump to","Check the storefront","ext","Step 5",function(){openAcc("s5",true)}]];
  q=q.toLowerCase().trim();
  var r=A.filter(function(c){return !q||c[1].toLowerCase().indexOf(q)>-1});
  if(q)P.forEach(function(x){if((x.n+" "+x.c).toLowerCase().indexOf(q)>-1)r.push(["Products",x.n,"tag",st(x),function(){openEd(x.id)}])});
  return r}
function draw(){cl=cmds(pq.value);var h="",g="";cl.forEach(function(c,i){if(c[0]!=g){g=c[0];h+="<li class='pg' role='presentation'>"+g+"</li>"}h+="<li role='option' class='pi"+(i==pi?" on":"")+"' data-i='"+i+"'>"+ic(c[2])+"<span>"+esc(c[1])+"</span><em>"+esc(c[3])+"</em></li>"});
  pl.innerHTML=h||"<li class='pe'>No match. Try \u201cphotos\u201d, \u201chours\u201d or a product name.</li>"}
function openPal(){lastF=document.activeElement;pal.hidden=false;pq.value="";pi=0;draw();pq.focus()}
function closePal(){pal.hidden=true;if(lastF&&lastF.focus)lastF.focus()}
function run(i){var c=cl[i];if(!c)return;closePal();setTimeout(c[4],60)}
$("sw").onclick=function(e){e.stopPropagation();openPal()};
pq.oninput=function(){pi=0;draw()};
pl.onclick=function(e){var li=e.target.closest(".pi");if(li)run(+li.dataset.i)};
pl.onmousemove=function(e){var li=e.target.closest(".pi");if(li&&+li.dataset.i!==pi){pi=+li.dataset.i;pl.querySelectorAll(".pi").forEach(function(x){x.classList.toggle("on",+x.dataset.i===pi)})}};
pal.onclick=function(e){if(e.target===pal)closePal()};
addEventListener("keydown",function(e){
  if(!$("app").hidden&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"){e.preventDefault();pal.hidden?openPal():closePal();return}
  if(!$("ed").hidden&&e.key==="Escape"){closeEd();return}
  if(pal.hidden)return;
  if(e.key==="Escape")closePal();
  else if(e.key==="Tab")e.preventDefault();
  else if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();if(!cl.length)return;pi=(pi+(e.key==="ArrowDown"?1:-1)+cl.length)%cl.length;draw();var on=pl.querySelector(".on");if(on)on.scrollIntoView({block:"nearest"})}
  else if(e.key==="Enter"){e.preventDefault();run(pi)}});

/* greeting, button label width, theme */
var d0=new Date(),hr=d0.getHours();
$("gr").textContent=hr<12?"Good morning":hr<18?"Good afternoon":"Good evening";
$("dt").textContent=d0.toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long"})+". Work from the top; fold away each step as you finish it.";
function cw(){var l=document.querySelector(".cta .lbl");l.style.setProperty("--w1",Math.ceil(l.querySelector(".a").offsetWidth)+1+"px");l.style.setProperty("--w2",Math.ceil(l.querySelector(".b").offsetWidth)+1+"px")}
var root=document.documentElement;
try{var sv=localStorage.getItem("nl-theme");if(sv)root.dataset.theme=sv}catch(er){}
function dark(){return root.dataset.theme?root.dataset.theme==="dark":matchMedia("(prefers-color-scheme:dark)").matches}
function tl(){$("tlab").textContent=dark()?"Light mode":"Dark mode"}tl();
$("theme").onclick=function(e){e.stopPropagation();root.dataset.theme=dark()?"light":"dark";try{localStorage.setItem("nl-theme",root.dataset.theme)}catch(er){}tl()};
