import re

with open('src/pages/Productos.jsx', 'r', encoding='utf-8') as f:
    content = f.read()

# Replace the stats rendering block in Productos.jsx
old_stats = """          <div
            key={stat.key}
            className="relative cursor-pointer"
            onClick={() => toggleStat(stat.key)}
          >
            {/* Icon pill */}
            <div className={`p-3 rounded-2xl border ${stat.bg} ${stat.border} ${stat.color} shadow-sm hover:shadow-md transition-all`}>
              <stat.icon size={22} />
            </div>
            {/* Popover on click */}
            <div className={`absolute top-full ${index === 0 ? 'left-0' : index === arr.length - 1 ? 'right-0' : 'left-1/2 -translate-x-1/2'} mt-2 z-50 transition-opacity duration-200 ${activeStat === stat.key ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
              <div className={`absolute top-0 ${index === 0 ? 'left-5' : index === arr.length - 1 ? 'right-5' : 'left-1/2 -translate-x-1/2'} -mt-1 w-2 h-2 bg-slate-800 rotate-45`}></div>
              <div className="relative bg-slate-800 text-white text-xs rounded-xl px-4 py-2.5 text-center shadow-xl whitespace-nowrap">
                <p className="font-medium text-slate-300 uppercase tracking-wider text-[10px]">{stat.label}</p>
                <p className="text-xl font-bold leading-tight">{stat.value}</p>
              </div>
            </div>
          </div>"""

new_stats = """          <div
            key={stat.key}
            className="relative cursor-pointer group"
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
          </div>"""

# Ensure we use raw strings and properly escape if needed. Since we are just using replace, it's fine.
content = content.replace(old_stats, new_stats)

# Also fix the gap-6 to gap-8 in Productos.jsx
content = content.replace('className="flex flex-wrap gap-6 mb-8"', 'className="flex flex-wrap gap-8 mb-8"')

with open('src/pages/Productos.jsx', 'w', encoding='utf-8') as f:
    f.write(content)

print("Success for Productos.jsx")
