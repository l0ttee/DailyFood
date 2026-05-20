const { contextBridge, ipcRenderer } = require('electron');
 
contextBridge.exposeInMainWorld('matlogg', {
  leggTilMaaltid: (data) => ipcRenderer.invoke('legg-til-maaltid', data),
  hentMaaltider: (periode) => ipcRenderer.invoke('hent-maaltider', periode),
  slettMaaltid: (id) => ipcRenderer.invoke('slett-maaltid', id),
  hentAlleDatoer: () => ipcRenderer.invoke('hent-alle-datoer'),
});
 