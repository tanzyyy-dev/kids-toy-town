/** すべてコードで描いたアイコン */
export const Coin = () => (
  <svg viewBox="0 0 40 40" className="ico" aria-hidden><circle cx="20" cy="21.5" r="17" fill="#d98e12" /><circle cx="20" cy="19" r="17" fill="#ffcf3a" /><circle cx="20" cy="19" r="12.5" fill="#ffe27a" /><path d="M20 10.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" fill="#f2a81d" /></svg>
);
export const Speaker = ({ off }: { off: boolean }) => (
  <svg viewBox="0 0 40 40" className="ico" aria-hidden><path d="M6 15.5q0-2 2-2h6l8-6.6q2-1.4 2 1v24.2q0 2.4-2 1L14 26.5H8q-2 0-2-2z" fill="currentColor" />
    {off ? <path d="M28.5 15.5l8 9m0-9l-8 9" stroke="#f2544f" strokeWidth="4" strokeLinecap="round" /> : <path d="M28.5 15q4 5 0 10M33 11q7.5 9 0 18" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" fill="none" />}
  </svg>
);
export const Gear = () => (
  <svg viewBox="0 0 40 40" className="ico" aria-hidden><g fill="currentColor">{[0, 45, 90, 135].map((a) => <rect key={a} x="16" y="4" width="8" height="32" rx="3" transform={`rotate(${a} 20 20)`} />)}<circle cx="20" cy="20" r="11.5" /></g><circle cx="20" cy="20" r="5" fill="#fff" /></svg>
);
export const Wand = () => (
  <svg viewBox="0 0 64 64" className="ico" aria-hidden><rect x="10" y="26" width="44" height="31" rx="7" fill="#fff" /><rect x="6" y="19" width="52" height="13" rx="5" fill="#fff3c4" /><rect x="27" y="19" width="10" height="38" fill="#ff6f61" /><path d="M32 19C24 4 10 8 16 16q5 5 16 3zm0 0C40 4 54 8 48 16q-5 5-16 3z" fill="#ff6f61" /><path d="M52 40l2 4.2 4.6.6-3.4 3.2.9 4.6-4.1-2.2-4.1 2.2.9-4.6-3.4-3.2 4.6-.6z" fill="#ffcf3a" stroke="#fff" strokeWidth="1.5" /></svg>
);
export const Close = () => <svg viewBox="0 0 40 40" className="ico" aria-hidden><path d="M11 11l18 18m0-18L11 29" stroke="currentColor" strokeWidth="6" strokeLinecap="round" /></svg>;
export const Check = () => <svg viewBox="0 0 40 40" className="ico" aria-hidden><circle cx="20" cy="20" r="18" fill="#4fbf7a" /><path d="M11 20.5l6 6 12-13" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" /></svg>;
export const Music = () => <svg viewBox="0 0 40 40" className="ico" aria-hidden><g fill="currentColor"><ellipse cx="12" cy="30" rx="6.5" ry="5" /><ellipse cx="29" cy="26" rx="6.5" ry="5" /><path d="M14.5 30V10q0-2 2-2.5l16-3.5q3-.6 3 2v20h-4V13l-13 3v14z" /></g></svg>;
export const Horn = () => <svg viewBox="0 0 40 40" className="ico" aria-hidden><circle cx="9" cy="20" r="6.5" fill="#f2544f" /><path d="M14 17.5h6L33 9q2-1 2 1v20q0 2-2 1l-13-8.5h-6z" fill="currentColor" /></svg>;
