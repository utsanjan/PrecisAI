import { createContext, useContext } from "react";

// toast("Copied") or toast("Deleted", { action: { label: "Undo", onClick } })
export const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);
