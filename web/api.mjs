import {createSparkAPI} from './spark.mjs?v=spark-3';
import {academicDemo,migrateAcademic} from './academic-demo.mjs';
import {participation,checkCode} from './academic-domain.mjs';
import {config} from './config.mjs?v=cic-2027-live-1';
import {validateSchema,validateAnswers,attendanceGate,validateImage} from './domain.mjs?v=vivid-1';
const key='eventflow-demo-v1'+(typeof location!=='undefined'&&new URLSearchParams(location.search).get('preview')==='academic'?'-academic-review':'');
const clone=v=>structuredClone(v);
const id=()=>crypto.randomUUID();
// La suite activa explícitamente el adaptador local. El sitio publicado usa Firebase.
export const demo=config.mode==='demo'||globalThis.__EVENTFLOW_TEST_DEMO__===true;
let state, user, live;
const seed=()=>{
 const event={id:'encuentro-2026',title:'Encuentro de conocimiento',description:'Un espacio para conectar ideas, compartir experiencias y construir lo que sigue. Completa tu inscripción y acompáñanos en nuestras conferencias.',location:'Bogotá · Auditorio principal',date:'2026-11-20',published:true,version:1,questions:[
 {id:'organization',label:'¿A qué organización perteneces?',type:'text',required:true,step:1},
 {id:'profile',label:'¿Cuál es tu perfil?',type:'select',options:['Profesional','Estudiante','Invitado'],required:true,step:1},
 {id:'university',label:'Nombre de tu universidad',type:'text',required:true,step:1,condition:{field:'profile',operator:'eq',value:'Estudiante'}},
 {id:'interests',label:'¿Qué temas te interesan?',type:'checkbox',options:['Innovación','Liderazgo','Tecnología'],required:true,step:2},
 {id:'accessibility',label:'¿Necesitas algún ajuste para participar?',type:'radio',options:['Sí','No'],required:true,step:2},
 {id:'details',label:'Cuéntanos qué necesitas',type:'textarea',required:true,step:2,condition:{field:'accessibility',operator:'eq',value:'Sí'}}]};
 const now=Date.now();
 return {events:[event],registrations:[{id:'demo-inscripcion',eventId:event.id,uid:'demo-participant',name:'Andrea Martínez',email:'andrea@example.com',status:'pending',payment:'pending',createdAt:new Date(now).toISOString(),answers:{organization:'Organización ejemplo',profile:'Profesional',interests:['Innovación'],accessibility:'No'},version:1}],conferences:[{id:'demo-conferencia',eventId:event.id,title:'Ideas que transforman',speaker:'Equipo organizador',location:'Auditorio principal',opensAt:new Date(now-3600000).toISOString(),closesAt:new Date(now+86400000).toISOString(),active:true}],attendance:[],jobs:[],settings:{ccEmail:'',label:'Inscripciones/EventFlow',paymentUrl:'',organizer:'Equipo organizador'}};
};
function persist(){localStorage.setItem(key,JSON.stringify(state));}
export async function init(){
 if(demo){try{state=JSON.parse(localStorage.getItem(key))||seed()}catch{state=seed()}migrateAcademic(state);persist();user={uid:'demo-admin',name:'Administrador demo',email:'admin@example.com',admin:true};return user;}
 if(config.mode!=='firebase-spark')throw new Error('Seleccione demo o firebase-spark en config.mjs.');
 if(!config.firebase.projectId||!config.firebase.apiKey)throw new Error('Complete la configuración web de Firebase.');
 const base='https://www.gstatic.com/firebasejs/12.4.0/';
 const [appSDK,authSDK,firestoreSDK]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);
 const app=appSDK.initializeApp(config.firebase),auth=authSDK.getAuth(app),db=firestoreSDK.getFirestore(app);
 live={auth,authSDK,db,firestoreSDK,api:createSparkAPI({db,sdk:firestoreSDK,auth,config})};
 await authSDK.authStateReady?.(auth); // Versiones sin helper usan el observador abajo.
 await new Promise(resolve=>{const unsub=authSDK.onAuthStateChanged(auth,u=>{user=u;unsub();resolve()})});
 return await currentUser();
}
export async function currentUser(){if(demo)return user;const u=live.auth.currentUser;if(!u||u.isAnonymous)return null;await u.reload();let admin=false;if(u.emailVerified){const token=await u.getIdTokenResult();if(token.claims.email_verified!==true)await u.getIdToken(true);await live.api('myProfile');const marker=await live.firestoreSDK.getDoc(live.firestoreSDK.doc(live.db,'admins',u.uid));admin=marker.exists()&&marker.data().enabled===true;}return {uid:u.uid,email:u.email,name:u.displayName||u.email,admin,verified:u.emailVerified};}
export async function login(email,password,signup=false,name=''){
 if(demo){email=email.trim().toLowerCase();let a=state.accounts.find(a=>a.email===email);if(!a&&email!=='admin@example.com'){a={uid:id(),email,name:name||'Participante demo',role:'attendee',activated:signup};state.accounts.push(a);persist();}user=email==='admin@example.com'?{uid:'demo-admin',email,name:'Administrador demo',admin:true,role:'admin'}:{...a,admin:false};return user;}
 const result=await live.authSDK[signup?'createUserWithEmailAndPassword':'signInWithEmailAndPassword'](live.auth,email,password);
 if(signup){await live.authSDK.updateProfile(result.user,{displayName:name});await live.authSDK.sendEmailVerification(result.user);}
 return currentUser();
}
export async function completeEmailAccess(email,url=location.href){if(demo)return login(email,'demo');await live.authSDK.signInWithEmailLink(live.auth,email,url);return currentUser();}
export function isEmailAccess(){return !demo&&live.authSDK.isSignInWithEmailLink(live.auth,location.href);}
export async function completeActivation(code,password){const email=await live.authSDK.verifyPasswordResetCode(live.auth,code);await live.authSDK.confirmPasswordReset(live.auth,code,password);await live.authSDK.signInWithEmailAndPassword(live.auth,email,password);await call('activateAccount');return currentUser();}
export async function setAccountPassword(password){if(demo){await call('activateAccount',{password});return currentUser();}const p=await call('myProfile'),rs=await call('myRegistrations');if(p.role!=='judge'&&!rs.some(r=>r.status==='approved'&&r.payment==='approved'))throw Error('Espere la aprobación del pago para activar su cuenta.');await live.authSDK.updatePassword(live.auth.currentUser,password);await call('activateAccount');return currentUser();}
export async function resetPassword(email){if(demo)return;await live.authSDK.sendPasswordResetEmail(live.auth,email);}
export async function logout(){if(demo){user=null;return}await live.authSDK.signOut(live.auth);}
export function resetDemo(){localStorage.removeItem(key);location.reload();}
export async function call(action,data={}){
 if(!demo){
   if(['registerGuest','requestAccess'].includes(action)&&!live.auth.currentUser)await live.authSDK.signInAnonymously(live.auth);
   let result;try{result=await live.api(action,data);}catch(e){if(e.code==='permission-denied')throw Error('No está autorizado para esta operación. Revise sus datos, su acceso y el plazo del trámite.');if(e.code==='resource-exhausted')throw Error('El servicio alcanzó su cuota disponible. El equipo organizador debe revisar la capacidad antes de continuar.');throw e;}
   const normalize=v=>v&&typeof v.toDate==='function'?v.toDate().toISOString():Array.isArray(v)?v.map(normalize):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,val])=>[k,normalize(val)])):v;
   return normalize(result);
 }
 const adminActions=['listEvents','saveEvent','publishEvent','listRegistrations','listAttendance','updateRegistration','saveConference','getSettings','updateSettings','listJobs','retryJob'];
 if(adminActions.includes(action)&&!user?.admin)throw new Error('Acceso exclusivo del administrador.');
 const event=state.events.find(e=>e.id===data.eventId);
 const registration=state.registrations.find(r=>r.id===data.registrationId);
 const enqueue=(kind,payload)=>{const job={id:id(),kind,status:'demo',payload,createdAt:new Date().toISOString()};state.jobs.unshift(job);};
 if(action==='registerGuest'){const e=state.events.find(e=>e.id===data.eventId);if(!e?.published)throw Error('Formulario no disponible.');data={...data,answers:validateAnswers(e.publishedQuestions||e.questions,data.answers)};}
 const extra=academicDemo(action,data,{state,user,id,enqueue});if(extra.handled){persist();return clone(extra.result);}
 let result;
 switch(action){
 case 'listEvents':result=state.events;break;
 case 'getEvent':if(!event?.published)throw new Error('El formulario no está publicado.');result={...event,...event.publicSnapshot,questions:event.publishedQuestions||event.questions};break;
 case 'saveEvent':{
   validateSchema(data.event);const clean=clone(data.event);
   const existing=state.events.find(e=>e.id===clean.id);
   if(existing){const snapshot=existing.publicSnapshot||{title:existing.title,description:existing.description,location:existing.location,date:existing.date,sections:clone(existing.sections||[]),appearance:clone(existing.appearance||{theme:'studio',layout:'cards',cover:'orbital'})};Object.assign(existing,{...clean,publicSnapshot:snapshot,published:existing.published,publishedQuestions:existing.publishedQuestions||clone(existing.questions),version:existing.version})}else{state.events.push({...clean,id:id(),published:false,version:0})}
   result=existing||state.events.at(-1);break;
 }
 case 'publishEvent':if(!event)throw new Error('Evento inexistente.');validateSchema(event);event.published=true;event.version++;event.publishedQuestions=clone(event.questions);event.publicSnapshot={title:event.title,description:event.description,location:event.location,date:event.date,sections:clone(event.sections||[]),appearance:clone(event.appearance||{theme:'studio',layout:'cards',cover:'orbital'})};result=event;break;
 case 'register':{
   if(!user)throw new Error('Inicia sesión para inscribirte.');if(!event?.published)throw new Error('Formulario no disponible.');
   const previous=state.registrations.find(r=>r.uid===user.uid&&r.eventId===event.id);
   if(previous){result=previous;break;}
   const answers=validateAnswers(event.publishedQuestions||event.questions,data.answers);
   const r={id:id(),uid:user.uid,eventId:event.id,name:data.profile?.name?.trim()||user.name,email:user.email,identification:data.profile?.identification||user.identification||user.uid,role:participation(data.profile?.role),answers,status:'pending',payment:'pending',version:event.version,createdAt:new Date().toISOString()};state.registrations.push(r);const a=state.accounts.find(a=>a.uid===user.uid);if(a){if(a.role!=='judge')a.role=r.role;a.identification=r.identification;}enqueue('registration',{...r,registrationId:r.id,eventTitle:event.title});result=r;break;
 }
 case 'listRegistrations':result=state.registrations.filter(r=>!data.eventId||r.eventId===data.eventId);break;
 case 'myRegistrations':if(!user)throw new Error('Inicia sesión.');result=state.registrations.filter(r=>r.uid===user.uid);break;
 case 'updateRegistration':{
   if(!registration)throw new Error('Inscripción inexistente.');
   if(data.status){if(!['pending','approved','rejected'].includes(data.status))throw new Error('Estado inválido.');registration.status=data.status;}
   if(data.payment){if(registration.status!=='approved')throw new Error('Primero aprueba la inscripción.');if(!['pending','approved','rejected'].includes(data.payment))throw new Error('Pago inválido.');registration.payment=data.payment;}
   if(data.role){registration.role=participation(data.role);const a=state.accounts.find(a=>a.uid===registration.uid);if(a&&a.role!=='judge')a.role=registration.role;}enqueue('status',{...registration,registrationId:registration.id,eventTitle:event?.title||'Evento'});result=registration;break;
 }
 case 'listConferences':if(!user)throw Error('Inicie sesión.');result=state.conferences.filter(c=>c.eventId===data.eventId).map(c=>user.admin?{...c,attendanceCode:state.conferenceSecrets[c.id]}:c);break;
 case 'saveConference':{
   const c=data.conference;if(!c.title?.trim()||Date.parse(c.closesAt)<=Date.parse(c.opensAt)||!Number.isFinite(Date.parse(c.opensAt))||!Number.isFinite(Date.parse(c.closesAt)))throw new Error('Revisa título y fechas de apertura y cierre.');
   if(c.speakerRegistrationId&&!state.registrations.some(r=>r.id===c.speakerRegistrationId&&r.eventId===c.eventId&&r.role==='speaker'&&r.status==='approved'&&r.payment==='approved'))throw Error('Seleccione un ponente con aprobación total.');const existing=state.conferences.find(x=>x.id===c.id);const clean={...c,id:existing?.id||id()};if(existing)Object.assign(existing,clean);else state.conferences.push(clean);state.conferenceSecrets[clean.id]||=crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase();result={...clean,attendanceCode:state.conferenceSecrets[clean.id]};break;
 }
 case 'myAttendance':result=state.attendance.filter(a=>a.uid===user?.uid);break;
 case 'listAttendance':result=state.attendance.filter(a=>!data.eventId||a.eventId===data.eventId);break;
 case 'stamp':{
   if(!registration||registration.uid!==user?.uid)throw new Error('Inscripción inválida.');
   const c=state.conferences.find(c=>c.id===data.conferenceId&&c.eventId===registration.eventId);if(!c)throw new Error('Conferencia inexistente.');attendanceGate(registration,c);checkCode(state.conferenceSecrets[c.id],data.code);validateImage(data.base64,data.mime);
   const previous=state.attendance.find(a=>a.registrationId===registration.id&&a.conferenceId===c.id);if(previous){result=previous;break;}
   const a={id:id(),uid:user.uid,registrationId:registration.id,conferenceId:c.id,eventId:c.eventId,stampedAt:new Date().toISOString(),certificateStatus:'demo',fileName:data.fileName};state.attendance.push(a);enqueue('certificate',{...registration,...a,conferenceTitle:c.title});result=a;break;
 }
 case 'getSettings':result=state.settings;break;
 case 'updateSettings':Object.assign(state.settings,data.settings);result=state.settings;break;
 case 'getPaymentLink':if(registration?.uid!==user?.uid||registration.status!=='approved')throw new Error('Inscripción no aprobada.');if(!state.settings.paymentUrl)throw new Error('El organizador aún no ha conectado el módulo de pagos.');result={url:state.settings.paymentUrl};break;
 case 'getCertificate':throw new Error('El certificado PDF y los correos se generan al conectar Apps Script. La demo no envía correos.');
 case 'listJobs':result=state.jobs;break;
 case 'retryJob':throw new Error('Los envíos están simulados en la demostración.');
 default:throw new Error('Operación no disponible.');
 }
 persist();return clone(result);
}
