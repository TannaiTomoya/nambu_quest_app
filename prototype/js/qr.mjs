import QRCode from 'qrcode';

// Render locally at an integral number of pixels per module, including a quiet zone.
export async function drawQR(canvas,text){
  const opts={errorCorrectionLevel:'Q',margin:4};
  return QRCode.toCanvas(canvas,text,{...opts,scale:8,color:{dark:'#042637',light:'#ffffff'}});
}
