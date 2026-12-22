/** Strict TTL for public price/inventory data: expired values are never returned,
 * concurrent refreshes coalesce, failures don't overwrite successful data. */
export function freshCache<K,V>(load: (key:K)=>Promise<V>, ttl: number, maxEntries=128, now=Date.now) {
  const cache = new Map<K,{value:V, at:number}>();
  const inFlight = new Map<K,Promise<V>>();
  return async (key:K): Promise<V> => {
    const hit=cache.get(key);
    if(hit && now()-hit.at < ttl) return hit.value;
    const pending=inFlight.get(key);
    if(pending) return pending;
    const request=Promise.resolve().then(()=>load(key)).then(value=>{
      cache.delete(key);
      cache.set(key,{value,at:now()});
      while(cache.size>maxEntries) cache.delete(cache.keys().next().value!);
      return value;
    }).finally(()=>inFlight.delete(key));
    inFlight.set(key,request);
    return request;
  };
}
