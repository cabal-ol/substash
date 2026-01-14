import { useState, useCallback } from 'react';

function App() {
  const [newPipeSubs, setNewPipeSubs] = useState([]);
  const [freeTubeSubs, setFreeTubeSubs] = useState([]);
  const [merged, setMerged] = useState([]);
  const [view, setView] = useState('import');
  const [selectedSubs, setSelectedSubs] = useState(new Set());

  const extractChannelId = (url) => {
    if (!url) return null;
    const channelMatch = url.match(/youtube\.com\/channel\/(UC[\w-]+)/);
    if (channelMatch) return channelMatch[1];
    if (url.startsWith('UC') && url.length >= 24) return url.substring(0, 24);
    return url;
  };

  const parseNewPipe = (content) => {
    try {
      const data = JSON.parse(content);
      const subs = data.subscriptions || [];
      return subs
        .map(sub => ({
          id: extractChannelId(sub.url),
          name: sub.name || 'Unknown',
          url: sub.url || '',
          source: 'newpipe'
        }))
        .filter(s => s.id && s.name);
    } catch (e) {
      console.error('NewPipe parse error:', e);
      return [];
    }
  };

  const parseFreeTube = (content) => {
    try {
      const lines = content.trim().split('\n');
      const allSubs = [];
      
      lines.forEach(line => {
        try {
          const data = JSON.parse(line);
          if (data.subscriptions && Array.isArray(data.subscriptions)) {
            data.subscriptions.forEach(sub => {
              if (sub.id && sub.name) {
                allSubs.push({
                  id: sub.id,
                  name: sub.name,
                  url: 'https://www.youtube.com/channel/' + sub.id,
                  source: 'freetube'
                });
              }
            });
          } else if (data.id && data.id.startsWith('UC') && data.name) {
            allSubs.push({
              id: data.id,
              name: data.name,
              url: 'https://www.youtube.com/channel/' + data.id,
              source: 'freetube'
            });
          }
        } catch (err) {
          // Skip unparseable lines
        }
      });
      
      return allSubs.filter(s => s.id && s.name);
    } catch (e) {
      console.error('FreeTube parse error:', e);
      return [];
    }
  };

  const handleFile = useCallback((file, type) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target.result;
      if (type === 'newpipe') {
        setNewPipeSubs(parseNewPipe(content));
      } else {
        setFreeTubeSubs(parseFreeTube(content));
      }
    };
    reader.readAsText(file);
  }, []);

  const handleDrop = (e, type) => {
    e.preventDefault();
    e.stopPropagation();
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file, type);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const computeDiff = useCallback(() => {
    const npIds = new Set(newPipeSubs.map(s => s.id));
    const ftIds = new Set(freeTubeSubs.map(s => s.id));
    return {
      onlyNewPipe: newPipeSubs.filter(s => !ftIds.has(s.id)),
      onlyFreeTube: freeTubeSubs.filter(s => !npIds.has(s.id)),
      inBoth: newPipeSubs.filter(s => ftIds.has(s.id))
    };
  }, [newPipeSubs, freeTubeSubs]);

  const performMerge = () => {
    const allSubs = new Map();
    
    newPipeSubs.forEach(sub => {
      if (sub && sub.id) allSubs.set(sub.id, sub);
    });
    
    freeTubeSubs.forEach(sub => {
      if (sub && sub.id && !allSubs.has(sub.id)) {
        allSubs.set(sub.id, {
          ...sub,
          url: 'https://www.youtube.com/channel/' + sub.id
        });
      }
    });

    const mergedList = Array.from(allSubs.values())
      .filter(s => s && s.id && s.name)
      .sort((a, b) => (a.name || '').toLowerCase().localeCompare((b.name || '').toLowerCase()));
    
    setMerged(mergedList);
    setSelectedSubs(new Set(mergedList.map(s => s.id)));
    setView('export');
  };

  const exportNewPipe = async () => {
    const selectedList = merged.filter(s => selectedSubs.has(s.id));
    const output = {
      app_version: "0.27.0",
      app_version_int: 997,
      subscriptions: selectedList.map(sub => ({
        service_id: 0,
        url: sub.url || ('https://www.youtube.com/channel/' + sub.id),
        name: sub.name || 'Unknown'
      }))
    };

    const jsonString = JSON.stringify(output, null, 2);

    if (window.__TAURI__) {
      const { save } = await import('@tauri-apps/api/dialog');
      const { writeTextFile } = await import('@tauri-apps/api/fs');
      
      const filePath = await save({
        defaultPath: 'subscriptions_merged.json',
        filters: [{ name: 'JSON', extensions: ['json'] }]
      });
      
      if (filePath) {
        await writeTextFile(filePath, jsonString);
      }
    } else {
      const blob = new Blob([jsonString], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'subscriptions_merged.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  };

  const toggleSub = (id) => {
    const newSelected = new Set(selectedSubs);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedSubs(newSelected);
  };

  const diff = computeDiff();
  const hasData = newPipeSubs.length > 0 || freeTubeSubs.length > 0;

  return (
    <div className="min-h-screen bg-zinc-900 text-zinc-100 p-6">
      <div className="max-w-4xl mx-auto">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-orange-500 mb-1">SubStash</h1>
          <p className="text-zinc-400 text-sm">Merge NewPipe and FreeTube subscriptions</p>
        </div>

        <div className="flex gap-2 mb-6">
          <button
            onClick={() => setView('import')}
            className={'px-4 py-2 rounded text-sm ' + (view === 'import' ? 'bg-orange-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700')}
          >
            Import
          </button>
          <button
            onClick={() => setView('compare')}
            disabled={!hasData}
            className={'px-4 py-2 rounded text-sm ' + (view === 'compare' ? 'bg-orange-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700 disabled:opacity-50')}
          >
            Compare
          </button>
          <button
            onClick={() => setView('export')}
            disabled={merged.length === 0}
            className={'px-4 py-2 rounded text-sm ' + (view === 'export' ? 'bg-orange-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700 disabled:opacity-50')}
          >
            Export
          </button>
        </div>

        {view === 'import' && (
          <div className="grid md:grid-cols-2 gap-4">
            <div
              onDrop={(e) => handleDrop(e, 'newpipe')}
              onDragOver={handleDragOver}
              className="border-2 border-dashed border-zinc-700 rounded-lg p-8 text-center hover:border-orange-500"
            >
              <div className="text-4xl mb-3">📱</div>
              <h3 className="font-medium mb-1">NewPipe</h3>
              <p className="text-zinc-500 text-sm mb-4">Drop .json file here</p>
              <input
                type="file"
                accept=".json"
                onChange={(e) => e.target.files[0] && handleFile(e.target.files[0], 'newpipe')}
                className="hidden"
                id="newpipe-input"
              />
              <label htmlFor="newpipe-input" className="inline-block px-4 py-2 bg-zinc-800 rounded text-sm cursor-pointer hover:bg-zinc-700">
                Browse
              </label>
              {newPipeSubs.length > 0 && (
                <div className="mt-4 text-green-500 text-sm">✓ {newPipeSubs.length} subscriptions loaded</div>
              )}
            </div>

            <div
              onDrop={(e) => handleDrop(e, 'freetube')}
              onDragOver={handleDragOver}
              className="border-2 border-dashed border-zinc-700 rounded-lg p-8 text-center hover:border-orange-500"
            >
              <div className="text-4xl mb-3">🖥️</div>
              <h3 className="font-medium mb-1">FreeTube</h3>
              <p className="text-zinc-500 text-sm mb-4">Drop .db file here</p>
              <input
                type="file"
                accept=".db,.json"
                onChange={(e) => e.target.files[0] && handleFile(e.target.files[0], 'freetube')}
                className="hidden"
                id="freetube-input"
              />
              <label htmlFor="freetube-input" className="inline-block px-4 py-2 bg-zinc-800 rounded text-sm cursor-pointer hover:bg-zinc-700">
                Browse
              </label>
              {freeTubeSubs.length > 0 && (
                <div className="mt-4 text-green-500 text-sm">✓ {freeTubeSubs.length} subscriptions loaded</div>
              )}
            </div>
          </div>
        )}

        {view === 'compare' && hasData && (
          <div className="space-y-6">
            <div className="grid grid-cols-3 gap-4 text-center">
              <div className="bg-zinc-800 rounded-lg p-4">
                <div className="text-2xl font-bold text-red-400">{diff.onlyNewPipe.length}</div>
                <div className="text-zinc-500 text-sm">Only in NewPipe</div>
              </div>
              <div className="bg-zinc-800 rounded-lg p-4">
                <div className="text-2xl font-bold text-green-400">{diff.inBoth.length}</div>
                <div className="text-zinc-500 text-sm">In Both</div>
              </div>
              <div className="bg-zinc-800 rounded-lg p-4">
                <div className="text-2xl font-bold text-blue-400">{diff.onlyFreeTube.length}</div>
                <div className="text-zinc-500 text-sm">Only in FreeTube</div>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              {diff.onlyNewPipe.length > 0 && (
                <div className="bg-zinc-800 rounded-lg p-4">
                  <h3 className="font-medium text-red-400 mb-3">Only in NewPipe</h3>
                  <div className="space-y-1 max-h-64 overflow-y-auto">
                    {diff.onlyNewPipe.map(sub => (
                      <div key={sub.id} className="text-sm text-zinc-300 py-1 px-2 bg-zinc-900 rounded">{sub.name}</div>
                    ))}
                  </div>
                </div>
              )}
              {diff.onlyFreeTube.length > 0 && (
                <div className="bg-zinc-800 rounded-lg p-4">
                  <h3 className="font-medium text-blue-400 mb-3">Only in FreeTube</h3>
                  <div className="space-y-1 max-h-64 overflow-y-auto">
                    {diff.onlyFreeTube.map(sub => (
                      <div key={sub.id} className="text-sm text-zinc-300 py-1 px-2 bg-zinc-900 rounded">{sub.name}</div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {diff.inBoth.length > 0 && (
              <details className="bg-zinc-800 rounded-lg">
                <summary className="p-4 cursor-pointer text-green-400 font-medium">
                  Shared subscriptions ({diff.inBoth.length})
                </summary>
                <div className="px-4 pb-4 grid grid-cols-2 md:grid-cols-3 gap-1 max-h-48 overflow-y-auto">
                  {diff.inBoth.map(sub => (
                    <div key={sub.id} className="text-xs text-zinc-400 py-1 px-2 bg-zinc-900 rounded truncate">{sub.name}</div>
                  ))}
                </div>
              </details>
            )}

            <button
              onClick={performMerge}
              className="w-full py-3 bg-orange-600 hover:bg-orange-500 rounded-lg font-medium"
            >
              Merge All → {newPipeSubs.length + diff.onlyFreeTube.length} subscriptions
            </button>
          </div>
        )}

        {view === 'compare' && !hasData && (
          <div className="text-center text-zinc-500 py-12">Import at least one subscription file to compare</div>
        )}

        {view === 'export' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <div>
                <span className="text-zinc-400">Selected: </span>
                <span className="font-medium">{selectedSubs.size}</span>
                <span className="text-zinc-500"> / {merged.length}</span>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setSelectedSubs(new Set(merged.map(s => s.id)))}
                  className="px-3 py-1 text-sm bg-zinc-800 rounded hover:bg-zinc-700"
                >
                  Select All
                </button>
                <button
                  onClick={() => setSelectedSubs(new Set())}
                  className="px-3 py-1 text-sm bg-zinc-800 rounded hover:bg-zinc-700"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="bg-zinc-800 rounded-lg p-2 max-h-96 overflow-y-auto">
              {merged.map(sub => (
                <label key={sub.id} className="flex items-center gap-3 p-2 hover:bg-zinc-700 rounded cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedSubs.has(sub.id)}
                    onChange={() => toggleSub(sub.id)}
                    className="w-4 h-4 accent-orange-500"
                  />
                  <span className="flex-1 truncate">{sub.name}</span>
                  <span className={'text-xs px-2 py-0.5 rounded ' + (sub.source === 'newpipe' ? 'bg-red-900 text-red-300' : 'bg-blue-900 text-blue-300')}>
                    {sub.source === 'newpipe' ? 'NP' : 'FT'}
                  </span>
                </label>
              ))}
            </div>

            <button
              onClick={exportNewPipe}
              disabled={selectedSubs.size === 0}
              className="w-full py-3 bg-green-600 hover:bg-green-500 disabled:bg-zinc-700 disabled:cursor-not-allowed rounded-lg font-medium"
            >
              Export as NewPipe JSON ({selectedSubs.size} channels)
            </button>
            <p className="text-zinc-500 text-sm text-center">This file can be imported into both NewPipe and FreeTube</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
