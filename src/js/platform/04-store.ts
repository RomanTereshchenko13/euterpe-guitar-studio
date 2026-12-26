/* ===================== Platform: storage =====================
   Where the settings and the progress are kept. The app reads and writes them only
   through `store`, so another shell (a native app around the same code, say) keeps them
   elsewhere by replacing this module with one that has the same exports.

   The calls are synchronous and throw when the storage refuses, as localStorage does: the
   save code catches that and tells the player (12-toolbar-state.ts saveState). A store
   whose writes are asynchronous would keep a copy in memory, filled before the app starts,
   and write through it. */
export interface Store {
  /** the text saved under key, or null; throws if the storage can't be read */
  read(key: string): string | null;
  /** throws if the storage refuses the write (full, disabled, private browsing) */
  write(key: string, value: string): void;
  remove(key: string): void;
  /** ask that what is stored not be evicted: best effort, and never at boot, since Firefox may prompt */
  persist(): void;
}

export const store: Store = {
  read: key => localStorage.getItem(key),
  write: (key, value) => { localStorage.setItem(key, value); },
  remove: key => { localStorage.removeItem(key); },
  persist(){
    try{
      const st = (typeof navigator!=='undefined') ? navigator.storage : null;
      if(!st || typeof st.persist!=='function') return;
      const ask = ()=>st.persist().catch(()=>false);
      if(typeof st.persisted==='function') st.persisted().then(p=>{ if(!p) ask(); }).catch(_=>{});
      else ask();
    }catch(_){}
  },
};
