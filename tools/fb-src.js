// Quelle für fb.js (Firebase-Anbindung). Neu bauen mit:
//   npm i firebase esbuild && npx esbuild tools/fb-src.js --bundle --minify --format=iife --outfile=fb.js
// fb.js stellt window.GFB bereit; index.html nutzt nur diese Schnittstelle.
import {initializeApp} from 'firebase/app';
import {getAuth,initializeAuth,indexedDBLocalPersistence,browserLocalPersistence,browserPopupRedirectResolver,onAuthStateChanged,GoogleAuthProvider,signInWithPopup,signInWithRedirect,getRedirectResult,
 signInWithEmailAndPassword,createUserWithEmailAndPassword,sendPasswordResetEmail,updateProfile,signOut,connectAuthEmulator} from 'firebase/auth';
import {initializeFirestore,persistentLocalCache,persistentMultipleTabManager,memoryLocalCache,doc,setDoc,getDoc,deleteDoc,collection,onSnapshot,connectFirestoreEmulator} from 'firebase/firestore';

function start(cfg){
 const app=initializeApp(cfg);
 let auth;try{auth=initializeAuth(app,{persistence:[indexedDBLocalPersistence,browserLocalPersistence],popupRedirectResolver:browserPopupRedirectResolver})}catch(e){auth=getAuth(app)}
 let db;try{db=initializeFirestore(app,{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})})}catch(e){db=initializeFirestore(app,{localCache:memoryLocalCache()})}
 if(cfg.emulator){connectAuthEmulator(auth,'http://'+cfg.emulator+':9099',{disableWarnings:true});connectFirestoreEmulator(db,cfg.emulator,8080)}
 getRedirectResult(auth).catch(()=>{});
 // Sammlung als kleines Objekt mit doc(id).set/delete und listen(cb)
 const col=path=>({
  doc:id=>({set:o=>setDoc(doc(db,path,id),o),delete:()=>deleteDoc(doc(db,path,id))}),
  listen:(cb,err)=>onSnapshot(collection(db,path),{includeMetadataChanges:true},s=>cb({docs:s.docs.map(d=>({id:d.id,data:()=>d.data()})),fromCache:s.metadata.fromCache,pending:s.metadata.hasPendingWrites}),err)});
 return{
  onAuth:cb=>onAuthStateChanged(auth,cb),
  google:async()=>{const p=new GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});
   try{return await signInWithPopup(auth,p)}catch(e){if(e&&(e.code==='auth/popup-blocked'||e.code==='auth/operation-not-supported-in-this-environment'))return signInWithRedirect(auth,p);throw e}},
  login:(m,pw)=>signInWithEmailAndPassword(auth,m,pw),
  register:async(m,pw,name)=>{const c=await createUserWithEmailAndPassword(auth,m,pw);if(name)try{await updateProfile(c.user,{displayName:name})}catch(e){}return c},
  reset:m=>sendPasswordResetEmail(auth,m),
  logout:()=>signOut(auth),
  userCol:uid=>col('users/'+uid+'/data'),
  live:{set:(code,o)=>setDoc(doc(db,'live',code),o),del:code=>deleteDoc(doc(db,'live',code)),
   watch:(code,cb,err)=>onSnapshot(doc(db,'live',code),s=>cb(s.exists()?s.data():null),err)},
  // Freunde: beliebige Dokumente/Sammlungen per Pfad (Regeln in firestore.rules entscheiden, was erlaubt ist)
  d:path=>({set:o=>setDoc(doc(db,path),o),get:()=>getDoc(doc(db,path)).then(s=>s.exists()?s.data():null),del:()=>deleteDoc(doc(db,path)),
   watch:(cb,err)=>onSnapshot(doc(db,path),s=>cb(s.exists()?s.data():null,s.metadata.fromCache),err)}),
  c:path=>({listen:(cb,err)=>onSnapshot(collection(db,path),s=>cb(s.docs.map(d=>({id:d.id,...d.data()}))),err)})}}
window.GFB={start};
