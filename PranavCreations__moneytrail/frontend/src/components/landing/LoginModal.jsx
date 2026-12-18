import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Lock, ArrowRight } from "lucide-react";
import BrandLogo from "../BrandLogo";

export default function LoginModal({ open, onClose, onSuccess }) {
  const [email, setEmail] = useState("analyst@moneytrail.ai");
  const [password, setPassword] = useState("••••••••••••");

  const handleSubmit = (e) => {
    e.preventDefault();
    onSuccess(email);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 backdrop-blur-sm p-4"
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.94, opacity: 0 }}
            className="liquid-glass w-full max-w-md rounded-3xl p-7 relative"
          >
            <button
              onClick={onClose}
              className="absolute right-4 top-4 p-2 rounded-full text-[#777777] hover:bg-white/80 cursor-pointer"
              aria-label="Close login modal"
            >
              <X className="w-4 h-4" />
            </button>

            <BrandLogo size={34} showSubtitle />
            <h3 className="mt-5 font-display text-xl font-bold text-[#171717]">
              Analyst Workspace Sign In
            </h3>
            <p className="text-xs text-[#777777] mt-1">
              Enter demo credentials to access the MoneyTrail AML Workbench.
            </p>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#171717] mb-1">
                  Analyst Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white/85 px-3.5 py-2.5 text-sm text-[#171717] focus:outline-none focus:border-[#4169E1]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#171717] mb-1">
                  Access Key
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white/85 px-3.5 py-2.5 text-sm text-[#171717] focus:outline-none focus:border-[#4169E1]"
                />
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold text-white cursor-pointer"
                style={{
                  background: "linear-gradient(135deg, #4169E1 0%, #7955E8 100%)",
                  boxShadow: "0 10px 24px -6px rgba(65, 105, 225, 0.5)",
                }}
              >
                <Lock className="w-4 h-4" />
                Sign In &amp; Open Dashboard
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
