import re

with open('src/pages/Mesas.jsx', 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Add state and ref at the top of component
state_str = """  const [searchingDoc, setSearchingDoc] = useState(false);"""
new_state_str = """  const [searchingDoc, setSearchingDoc] = useState(false);

  const [activeStat, setActiveStat] = useState(null);
  const statsRef = useRef(null);
  const toggleStat = (key) => setActiveStat(prev => prev === key ? null : key);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (statsRef.current && !statsRef.current.contains(event.target)) {
        setActiveStat(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);"""

content = content.replace(state_str, new_state_str)

# 2. Replace the stats rendering block
old_stats = """      {/* Stats Grid */}
      <div className="flex flex-wrap gap-3 mb-8">
        {[
          { label: 'Total Mesas', value: stats.total, icon: UtensilsCrossed, color: 'text-primary-600', bg: 'bg-primary-50', border: 'border-primary-100' },
          { label: 'Libres', value: stats.libres, icon: CheckCircle2, color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-100' },
          { label: 'Ocupadas', value: stats.ocupadas, icon: Coffee, color: 'text-rose-600', bg: 'bg-rose-50', border: 'border-rose-100' },
          { label: 'Reservadas', value: stats.reservadas, icon: Clock, color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-100' },
        ].map((stat, i) => (
          <div
            key={i}
            className="relative group cursor-default"
          >
            {/* Icon pill */}
            <div className={`p-3 rounded-2xl border ${stat.bg} ${stat.border} ${stat.color} shadow-sm hover:shadow-md transition-all`}>
              <stat.icon size={22} />
            </div>
            {/* Popover on hover */}
            <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 z-50 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-200">
              <div className="bg-slate-800 text-white text-xs rounded-xl px-3 py-2 text-center shadow-xl whitespace-nowrap">
                <p className="font-medium text-slate-300 uppercase tracking-wider text-[10px]">{stat.label}</p>
                <p className="text-xl font-bold leading-tight">{stat.value}</p>
              </div>
              <div className="w-2 h-2 bg-slate-800 rotate-45 mx-auto -mt-1"></div>
            </div>
          </div>
        ))}
      </div>"""

new_stats = """      {/* Stats Grid */}
      <div ref={statsRef} className="flex flex-wrap gap-8 mb-8">
        {[
          { key: 'total', label: 'Total Mesas', value: stats.total, icon: UtensilsCrossed, color: 'text-primary-600', bg: 'bg-primary-50', border: 'border-primary-100' },
          { key: 'libres', label: 'Libres', value: stats.libres, icon: CheckCircle2, color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-100' },
          { key: 'ocupadas', label: 'Ocupadas', value: stats.ocupadas, icon: Coffee, color: 'text-rose-600', bg: 'bg-rose-50', border: 'border-rose-100' },
          { key: 'reservadas', label: 'Reservadas', value: stats.reservadas, icon: Clock, color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-100' },
        ].map((stat, index, arr) => (
          <div
            key={stat.key}
            className="relative cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              toggleStat(stat.key);
            }}
          >
            {/* Icon and label container */}
            <div className="flex flex-col items-center gap-1">
              <div className={`p-3 rounded-2xl border ${stat.bg} ${stat.border} ${stat.color} shadow-sm hover:shadow-md transition-all`}>
                <stat.icon size={22} />
              </div>
              <span className="text-[10px] font-medium text-gray-500 uppercase tracking-wider">{stat.label}</span>
            </div>
            
            {/* Popover on click */}
            <div className={`absolute top-full ${index === 0 ? 'left-0' : index === arr.length - 1 ? 'right-0' : 'left-1/2 -translate-x-1/2'} mt-2 z-50 transition-opacity duration-200 ${activeStat === stat.key ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
              <div className={`absolute top-0 ${index === 0 ? 'left-5' : index === arr.length - 1 ? 'right-5' : 'left-1/2 -translate-x-1/2'} -mt-1 w-2 h-2 bg-slate-800 rotate-45`}></div>
              <div className="relative bg-slate-800 text-white text-xs rounded-xl px-4 py-2.5 text-center shadow-xl whitespace-nowrap">
                <p className="font-medium text-slate-300 uppercase tracking-wider text-[10px]">{stat.label}</p>
                <p className="text-xl font-bold leading-tight">{stat.value}</p>
              </div>
            </div>
          </div>
        ))}
      </div>"""

content = content.replace(old_stats, new_stats)

with open('src/pages/Mesas.jsx', 'w', encoding='utf-8') as f:
    f.write(content)

print("Success for Mesas.jsx")
