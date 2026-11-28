import { ApplicationConfig, isDevMode, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideServiceWorker } from '@angular/service-worker';
import { provideRouter, withComponentInputBinding, withHashLocation } from '@angular/router';
import { getApp, initializeApp, provideFirebaseApp } from '@angular/fire/app';
import { getAuth, provideAuth } from '@angular/fire/auth';
import { initializeFirestore, provideFirestore, getFirestore } from '@angular/fire/firestore';
import { persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';

import { environment, firebaseConfigurado } from '../environments/environment';
import { routes } from './app.routes';

/**
 * Firebase solo se carga si hay configuración. Así la aplicación funciona en modo local aunque
 * todavía no se haya creado el proyecto de Firebase.
 */
const proveedoresFirebase = firebaseConfigurado
  ? [
      provideFirebaseApp(() => initializeApp(environment.firebase)),
      provideAuth(() => getAuth()),
      provideFirestore(() => {
        try {
          return initializeFirestore(getApp(), {
            // Caché persistente y compartida entre pestañas: los datos siguen disponibles sin conexión.
            localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
          });
        } catch {
          // Navegadores sin IndexedDB (o modo privado muy restrictivo): se usa la caché en memoria.
          return getFirestore(getApp());
        }
      }),
    ]
  : [];

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Rutas con #: la aplicación es un único index.html (sin reglas de reescritura en el servidor).
    provideRouter(routes, withHashLocation(), withComponentInputBinding()),
    // Service worker (PWA): solo en la versión publicada, no en desarrollo.
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
    ...proveedoresFirebase,
  ],
};
