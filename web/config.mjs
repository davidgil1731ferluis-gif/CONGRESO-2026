// Configuración pública. No añadir contraseñas, tokens privados ni cuentas de servicio.
export const config={
 mode:'firebase-spark', // Firebase Authentication y Firestore reales; revisar la conexión de Apps Script.
 firebase:{
  apiKey:'AIzaSyCH7D2yZnywe32_GwvjO5vdOo0HKivzQ0c',
  authDomain:'cic-2027.firebaseapp.com',
  projectId:'cic-2027',
  storageBucket:'cic-2027.firebasestorage.app', // Metadato del proyecto; los archivos se guardan en Drive.
  messagingSenderId:'251774778171',
  appId:'1:251774778171:web:511ec7ad6c57ede287151e'
 },
 appsScriptUrl:'https://script.google.com/macros/s/AKfycbw30ILdPRe1GhnDe97oWQgirvUZsRTUhU5H2mvCMglYkcpRsGFMLCkW-Jr57NBjc8nEXw/exec', // URL pública /exec para evidencias y descargas privadas de Drive.
 brand:'EventFlow'
};
