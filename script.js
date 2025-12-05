
// Simple static app using Chart.js and manual polynomial regression
(function(){
  // Utilities: solve linear system (Gaussian elimination) - from earlier code
  const EPS = 1e-12;
  function deepCopyMatrix(m){ return m.map(row => row.slice()); }
  function solveLinearSystem(matrixIn, rhsIn){
    const matrix = deepCopyMatrix(matrixIn);
    const rhs = rhsIn.slice();
    const n = matrix.length;
    if(n===0) return [];
    for(let i=0;i<n;i++){
      let maxRow = i;
      for(let k=i+1;k<n;k++) if(Math.abs(matrix[k][i])>Math.abs(matrix[maxRow][i])) maxRow=k;
      [matrix[i],matrix[maxRow]]=[matrix[maxRow],matrix[i]];
      [rhs[i],rhs[maxRow]]=[rhs[maxRow],rhs[i]];
      if(Math.abs(matrix[i][i])<EPS) matrix[i][i]=EPS;
      for(let k=i+1;k<n;k++){
        const c = -matrix[k][i]/matrix[i][i];
        for(let j=i;j<n;j++) matrix[k][j]+=c*matrix[i][j];
        rhs[k]+=c*rhs[i];
      }
    }
    const x = new Array(n).fill(0);
    for(let i=n-1;i>=0;i--){
      let sum=0;
      for(let j=i+1;j<n;j++) sum+=matrix[i][j]*x[j];
      const denom = Math.abs(matrix[i][i])<EPS?EPS:matrix[i][i];
      x[i] = (rhs[i]-sum)/denom;
    }
    return x;
  }

  function calculatePolynomialRegression(yData, degree=3){
    const n = yData.length;
    if(n===0) return new Array(degree+1).fill(0);
    const X = new Array(2*degree+1).fill(0);
    for(let i=0;i<n;i++){
      let xp=1;
      for(let k=0;k<=2*degree;k++){ X[k]+=xp; xp*=i; }
    }
    const Y = new Array(degree+1).fill(0);
    for(let i=0;i<n;i++){
      const y=yData[i]; let xp=1;
      for(let k=0;k<=degree;k++){ Y[k]+=y*xp; xp*=i; }
    }
    const B = new Array(degree+1).fill(0).map(()=>new Array(degree+1).fill(0));
    const D = new Array(degree+1).fill(0);
    for(let i=0;i<=degree;i++){
      for(let j=0;j<=degree;j++) B[i][j] = X[i+j];
      D[i]=Y[i];
    }
    return solveLinearSystem(B,D);
  }

  // Mock data generator
  function generateMockData(){
    const now = Date.now();
    const day = 86400000;
    const base = 65000;
    return Array.from({length:30},(_,i)=>{
      const x=i/10;
      const trend = Math.sin(x)*5000 + i*200;
      const noise = (Math.random()-0.5)*500;
      return {timestamp: now - ((29-i)*day), rawPrice: base + trend + noise};
    });
  }

  // DOM references
  const btn = document.getElementById('btnRefresh');
  const ds = document.getElementById('dataSource');
  const convexityValue = document.getElementById('convexityValue');
  const stabilityValue = document.getElementById('stabilityValue');
  const heatmap = document.getElementById('heatmap');

  // Charts
  const priceCtx = document.getElementById('priceChart').getContext('2d');
  const secondCtx = document.getElementById('secondChart').getContext('2d');

  let priceChart = new Chart(priceCtx, {
    type: 'line',
    data: { labels: [], datasets: [
      { label: 'Raw', data: [], borderColor:'#3b82f6', borderWidth:1, pointRadius:0, tension:0.2 },
      { label: 'Fitted', data: [], borderColor:'#8b5cf6', borderWidth:2, pointRadius:0, tension:0.4 }
    ]},
    options: { responsive:true, maintainAspectRatio:false, plugins:{legend:{display:true}}, scales:{y:{beginAtZero:false}} }
  });

  let secondChart = new Chart(secondCtx, {
    type:'bar',
    data:{ labels:[], datasets:[ { label:"f''(x)", data:[], backgroundColor: '#10b981' } ] },
    options:{ responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{beginAtZero:false}} }
  });

  // Main analyze function
  function analyzeAndRender(data){
    ds.textContent = 'Simulation';
    const prices = data.map(d=>d.rawPrice);
    const coeffs = calculatePolynomialRegression(prices,3); // a0,a1,a2,a3
    const [a0,a1,a2,a3] = coeffs;
    const analyzed = data.map((d,i)=>{
      const fitted = a0 + a1*i + a2*i*i + a3*i*i*i;
      const first = a1 + 2*a2*i + 3*a3*i*i;
      const second = 2*a2 + 6*a3*i;
      return {...d, fittedPrice: fitted, firstDerivative:first, secondDerivative:second, date: new Date(d.timestamp).toLocaleDateString()};
    });

    // Update price chart
    const labels = analyzed.map((d,i)=>`T${i}`);
    priceChart.data.labels = labels;
    priceChart.data.datasets[0].data = analyzed.map(d=>d.rawPrice);
    priceChart.data.datasets[1].data = analyzed.map(d=>d.fittedPrice);
    priceChart.update();

    // Update second derivative chart
    secondChart.data.labels = labels;
    secondChart.data.datasets[0].data = analyzed.map(d=>d.secondDerivative);
    // color bars positive/negative
    secondChart.data.datasets[0].backgroundColor = analyzed.map(d=> d.secondDerivative>0? 'rgba(16,185,129,0.7)' : 'rgba(244,63,94,0.7)');
    secondChart.update();

    // Heatmap
    heatmap.innerHTML = '';
    analyzed.forEach(d=>{
      const div = document.createElement('div');
      const intensity = Math.min(1, Math.abs(d.secondDerivative)*0.08 + 0.12);
      div.style.background = d.secondDerivative>0 ? `rgba(16,185,129,${intensity})` : `rgba(244,63,94,${intensity})`;
      div.title = `${d.date} — f'': ${d.secondDerivative.toFixed(4)}`;
      heatmap.appendChild(div);
    });

    // Metrics
    const last = analyzed[analyzed.length-1];
    convexityValue.textContent = last ? last.secondDerivative.toFixed(4) : '0.0000';
    // stability: normalized average residual
    const residuals = analyzed.map(d => Math.abs(d.rawPrice - d.fittedPrice));
    const avgResidual = residuals.reduce((s,v)=>s+v,0)/residuals.length;
    const stability = Math.max(0, Math.min(100, Math.round(100 - (avgResidual / (last.fittedPrice||1) * 100))));
    stabilityValue.textContent = stability;
  }

  function loadAndRun(){
    // For simplicity, always use mock (works offline). You can extend to fetch CoinGecko later.
    const data = generateMockData();
    analyzeAndRender(data);
  }

  btn.addEventListener('click', function(){ loadAndRun(); });

  // initial
  loadAndRun();

})();
