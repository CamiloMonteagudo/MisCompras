/**
 * Configuración de Firebase (plan Spark, gratuito).
 *
 * 1. Crea un proyecto en https://console.firebase.google.com
 * 2. Añade una aplicación web (</>).
 * 3. Copia aquí los datos de «Configuración del SDK» → «Configuración de Firebase».
 * 4. Activa Authentication → Google y crea una base de datos Firestore.
 *
 * La configuración web de Firebase es pública (no es un secreto): protege los datos con las
 * reglas de `firestore.rules`, no ocultando estos valores.
 *
 * Si se deja vacía, la aplicación funciona en modo local y no muestra el acceso con Google.
 */
export const environment = {
  production: false,
  firebase: {
    apiKey: 'AIzaSyBEgrS7C0RPjvV2EL8fTsPqpgS4X8aj11A',
    authDomain: 'miscompras-5f162.firebaseapp.com',
    projectId: 'miscompras-5f162',
    storageBucket: 'miscompras-5f162.firebasestorage.app',
    messagingSenderId: '274490301708',
    appId: '1:274490301708:web:c0853613b7a86a1a1dbd29',
  },
};

/** true cuando los seis datos de Firebase están rellenos. */
export const firebaseConfigurado = Object.values(environment.firebase).every(
  (valor) => valor.trim().length > 0,
);
