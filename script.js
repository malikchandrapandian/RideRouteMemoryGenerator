/*
Copyright (c) 2026 Malik Chandra Pandian T
Licensed under the MIT License
*/
document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('memory-form');
    const generateBtn = document.getElementById('generate-btn');
    const downloadBtn = document.getElementById('download-btn');
    const shareBtn = document.getElementById('share-btn');
    const canvas = document.getElementById('memory-canvas');
    const ctx = canvas.getContext('2d');
    const placeholder = document.getElementById('canvas-placeholder');
    const cropContainer = document.getElementById('crop-container');
    const cropImage = document.getElementById('crop-image');

    let currentFileName = 'Ride_Memory';
    let cropper = null;

    // One day ride toggle
    const oneDayCheckbox = document.getElementById('one-day-ride');
    const endDateGroup = document.getElementById('end-date-group');
    const endDateInput = document.getElementById('end-date');

    oneDayCheckbox.addEventListener('change', (e) => {
        if (e.target.checked) {
            endDateGroup.style.display = 'none';
            endDateInput.required = false;
        } else {
            endDateGroup.style.display = 'flex';
            endDateInput.required = true;
        }
    });

    // Initialize Cropper when image uploaded
    document.getElementById('image-upload').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (event) => {
                cropImage.src = event.target.result;
                cropContainer.style.display = 'block';
                
                if (cropper) {
                    cropper.destroy();
                }
                
                const ratioVal = document.querySelector('input[name="aspect-ratio"]:checked').value;
                let aspect = ratioVal === '9:16' ? 9 / 16 : 16 / 9;
                
                cropper = new Cropper(cropImage, {
                    aspectRatio: aspect,
                    viewMode: 1,
                    background: false,
                    autoCropArea: 1,
                });
            };
            reader.readAsDataURL(file);
        }
    });

    // Update Cropper aspect ratio when aspect ratio changes
    const radioButtons = document.querySelectorAll('input[name="aspect-ratio"]');
    radioButtons.forEach(radio => {
        radio.addEventListener('change', (e) => {
            if (cropper) {
                let aspect = e.target.value === '9:16' ? 9 / 16 : 16 / 9;
                cropper.setAspectRatio(aspect);
            }
        });
    });

    generateBtn.addEventListener('click', async () => {
        if (!cropper) {
            alert('Please select a favorite picture for the background first!');
            return;
        }

        const riderName = document.getElementById('rider-name').value.trim();
        const bikeModel = document.getElementById('bike-model').value.trim();
        const startPoint = document.getElementById('start-point').value.trim();
        const endPoint = document.getElementById('end-point').value.trim();
        const startDate = document.getElementById('start-date').value;
        const isOneDay = document.getElementById('one-day-ride').checked;
        const endDate = isOneDay ? null : document.getElementById('end-date').value;
        const aspectRatio = document.querySelector('input[name="aspect-ratio"]:checked').value;
        const showQuote = document.getElementById('show-quote').checked;
        const customQuote = document.getElementById('custom-quote').value.trim() || 'CRUISING MEMORIES';

        generateBtn.innerText = 'Analyzing Route...';
        generateBtn.disabled = true;

        let roundtripDist = '??? KM';
        let elevation = '??? M';
        let routeCoords = null;

        try {
            // Fetch Geocode using Nominatim
            const startLocRes = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(startPoint)}&format=json&limit=1`);
            const endLocRes = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(endPoint)}&format=json&limit=1`);
            
            if (startLocRes.ok && endLocRes.ok) {
                const startLoc = await startLocRes.json();
                const endLoc = await endLocRes.json();
                
                if (startLoc.length > 0 && endLoc.length > 0) {
                    const sLat = startLoc[0].lat, sLon = startLoc[0].lon;
                    const eLat = endLoc[0].lat, eLon = endLoc[0].lon;

                    // Fetch Route using OSRM
                    const routeRes = await fetch(`https://router.project-osrm.org/route/v1/driving/${sLon},${sLat};${eLon},${eLat}?overview=simplified&geometries=geojson`);
                    if (routeRes.ok) {
                        const routeData = await routeRes.json();
                        if (routeData.code === "Ok" && routeData.routes.length > 0) {
                            const distanceKm = routeData.routes[0].distance / 1000;
                            roundtripDist = `${Math.round(distanceKm * 2)} KM`;
                            routeCoords = routeData.routes[0].geometry.coordinates; // [[lon, lat], ...]
                        }
                    }

                    // Fetch Elevation using Open-Meteo
                    const elevRes = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${eLat}&longitude=${eLon}`);
                    if (elevRes.ok) {
                        const elevData = await elevRes.json();
                        if (elevData.elevation && elevData.elevation.length > 0) {
                            elevation = `${Math.round(elevData.elevation[0])} M`;
                        }
                    }
                }
            }
        } catch (e) {
            console.error('API Error:', e);
        }

        generateBtn.innerText = 'Generating Graphic...';

        try {
            const safeName = riderName.replace(/[^a-z0-9]/gi, '_').toLowerCase() || 'rider';
            currentFileName = `${safeName}_route_memory_${aspectRatio.replace(':', 'x')}`;

            const exportWidth = aspectRatio === '16:9' ? 1920 : 1080;
            const exportHeight = aspectRatio === '9:16' ? 1920 : 1080;
            
            // Get cropped view securely
            const croppedCanvas = cropper.getCroppedCanvas({
                width: exportWidth,
                height: exportHeight,
                imageSmoothingEnabled: true,
                imageSmoothingQuality: 'high'
            });

            await document.fonts.ready;

            drawGraphic(croppedCanvas, {
                riderName: riderName || 'Mysterious Rider',
                bikeModel: bikeModel || 'Unknown Machine',
                startPoint: startPoint || 'Start',
                endPoint: endPoint || 'Destination',
                startDate: formatDate(startDate),
                endDate: isOneDay ? null : formatDate(endDate),
                aspectRatio,
                roundtripDist,
                elevation,
                routeCoords,
                showQuote,
                customQuote
            });

            placeholder.style.display = 'none';
            canvas.classList.add('drawn');
            downloadBtn.disabled = false;
            
            // Enable share button only if browser supports native file sharing
            if (navigator.share && navigator.canShare) {
                shareBtn.disabled = false;
                shareBtn.style.display = 'block';
            } else {
                shareBtn.style.display = 'none';
            }
        } catch (error) {
            console.error('Error generating graphic:', error);
            alert('Failed to generate memory graphic. Please try again.');
        } finally {
            generateBtn.innerText = 'Generate Memory';
            generateBtn.disabled = false;
        }
    });

    downloadBtn.addEventListener('click', () => {
        const link = document.createElement('a');
        link.download = `${currentFileName}.png`;
        link.href = canvas.toDataURL('image/png', 1.0);
        link.click();
    });

    if (shareBtn) {
        shareBtn.addEventListener('click', async () => {
            canvas.toBlob(async (blob) => {
                const file = new File([blob], `${currentFileName}.png`, { type: 'image/png' });
                if (navigator.canShare && navigator.canShare({ files: [file] })) {
                    try {
                        const originalHtml = shareBtn.innerHTML;
                        shareBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Sharing...';
                        await navigator.share({
                            files: [file],
                            title: 'Ride Route Memory',
                            text: 'Check out my latest motorcycle ride memory!',
                        });
                        shareBtn.innerHTML = originalHtml;
                    } catch (err) {
                        console.log('Share failed or was cancelled.', err);
                        shareBtn.innerHTML = '<i class="fa-brands fa-whatsapp"></i> Share to Apps';
                    }
                } else {
                    alert('Your browser does not support sharing images directly. Please download the graphic instead.');
                }
            }, 'image/png', 1.0);
        });
    }

    function formatDate(dateString) {
        if (!dateString) return 'Not Specified';
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
    }

    // drawGraphic now receives a perfect sized pre-cropped canvas
    function drawGraphic(img, data) {
        const isStory = data.aspectRatio === '9:16';
        const isLandscape = data.aspectRatio === '16:9';

        let width = isLandscape ? 1920 : 1080;
        let height = isStory ? 1920 : 1080;
        
        canvas.width = width;
        canvas.height = height;

        // 1. Draw Pre-cropped Image
        ctx.drawImage(img, 0, 0, width, height);

        // 2. Add Dark Gradient Overlay for rich contrast and classic feel
        const gradient = ctx.createLinearGradient(0, height * 0.1, 0, height);
        gradient.addColorStop(0, 'rgba(0, 0, 0, 0)');
        if (isStory) {
            gradient.addColorStop(0.5, 'rgba(0, 0, 0, 0.3)');
            gradient.addColorStop(1, 'rgba(0, 0, 0, 0.75)');
        } else {
            gradient.addColorStop(0.4, 'rgba(0, 0, 0, 0.2)');
            gradient.addColorStop(1, 'rgba(0, 0, 0, 0.7)');
        }
        
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);

        // 3. Draw Sub Title (Removed Royal Enfield top text as requested)
        if (data.showQuote) {
            ctx.font = '800 32px "Outfit", sans-serif';
            ctx.fillStyle = '#d4af37'; // Same color as route roundtrip text
            ctx.textAlign = 'center';
            ctx.letterSpacing = '2px';
            ctx.fillText(data.customQuote.toUpperCase(), width / 2, 80);
        }

        // 4. Coordinates layout starting from bottom up
        const bottomPadding = 80;
        let currentY = height - bottomPadding;

        const mapCenterX = isLandscape ? width * 0.18 : width / 2;
        const centerX = width / 2;
        const rightAnchorX = width - 80; // 80px from right edge

        const drawTextWithIcon = (iconChar, text, align, x, y, fontText, fontIcon, color, spacing = 15) => {
            ctx.font = fontIcon;
            const iconW = ctx.measureText(iconChar).width;
            ctx.font = fontText;
            const textW = ctx.measureText(text).width;
            const totalW = iconW + spacing + textW;
            
            let startX = x;
            if (align === 'center') startX = x - totalW / 2;
            else if (align === 'right') startX = x - totalW;
            
            ctx.textAlign = 'left';
            ctx.fillStyle = color;
            ctx.font = fontIcon;
            ctx.fillText(iconChar, startX, y);
            ctx.font = fontText;
            ctx.fillText(text, startX + iconW + spacing, y);
        };

        // --- Center: Rider Name, Bike Model, Dates ---
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f2ebd9'; 
        let nameFontSize = 80;
        if(data.riderName.length > 15) nameFontSize = 60;
        if(data.riderName.length > 20) nameFontSize = 50;

        ctx.font = `800 ${nameFontSize}px "Outfit", sans-serif`;
        ctx.shadowColor = 'rgba(0,0,0,0.8)';
        ctx.shadowBlur = 12;
        ctx.fillText(data.riderName.toUpperCase(), centerX, currentY);
        ctx.shadowBlur = 0; // Reset shadow

        // Bike Model
        currentY -= 60;
        ctx.shadowColor = 'rgba(0,0,0,0.8)';
        ctx.shadowBlur = 6;
        drawTextWithIcon('\uf21c', data.bikeModel.toUpperCase(), 'center', centerX, currentY, '500 36px "Inter", sans-serif', '900 36px "Font Awesome 6 Free"', '#d4af37');
        ctx.shadowBlur = 0;

        // Dates
        currentY -= 60;
        const datesText = data.endDate ? `${data.startDate}  —  ${data.endDate}` : `${data.startDate}`;
        drawTextWithIcon('\uf133', datesText, 'center', centerX, currentY, '600 24px "Inter", sans-serif', '900 24px "Font Awesome 6 Free"', '#8b8b8b');

        // --- Right (Landscape) or Stacked (Portrait): Route Stats ---
        let statsY = isLandscape ? height - bottomPadding - 30 : currentY - 50;

        if (isLandscape) {
            drawTextWithIcon('\uf6fc', `DESTINATION ELEVATION: ${data.elevation}`, 'right', rightAnchorX, statsY, '700 20px "Inter", sans-serif', '900 20px "Font Awesome 6 Free"', '#d4af37', 10);
            statsY -= 40;
            drawTextWithIcon('\uf4d7', `TOTAL ROUNDTRIP: ${data.roundtripDist}`, 'right', rightAnchorX, statsY, '700 20px "Inter", sans-serif', '900 20px "Font Awesome 6 Free"', '#d4af37', 10);
        } else {
            drawTextWithIcon('\uf4d7', `TOTAL ROUNDTRIP: ${data.roundtripDist}`, 'center', centerX, statsY, '700 20px "Inter", sans-serif', '900 20px "Font Awesome 6 Free"', '#d4af37', 10);
            statsY -= 35;
            drawTextWithIcon('\uf6fc', `DESTINATION ELEVATION: ${data.elevation}`, 'center', centerX, statsY, '700 20px "Inter", sans-serif', '900 20px "Font Awesome 6 Free"', '#d4af37', 10);
            currentY = statsY;
        }
        ctx.letterSpacing = '0px';

        // --- Left (Landscape) or Stacked (Portrait): Route Map Graphic ---
        const mapY = isLandscape ? height - bottomPadding - 160 : currentY - (isStory ? 220 : 200);
        const mapCX = isLandscape ? mapCenterX : centerX;
        
        let sX = isLandscape ? mapCX - 150 : width * 0.25;
        let sY = mapY;
        let eX = isLandscape ? mapCX + 150 : width * 0.75;
        let eY = mapY;

        if (data.routeCoords && data.routeCoords.length > 0) {
            // Handle actual Map Coordinates projection
            const minLon = Math.min(...data.routeCoords.map(c => c[0]));
            const maxLon = Math.max(...data.routeCoords.map(c => c[0]));
            const minLat = Math.min(...data.routeCoords.map(c => c[1]));
            const maxLat = Math.max(...data.routeCoords.map(c => c[1]));

            // Prevent divide by zero if start=end
            const lonRange = (maxLon - minLon) || 0.0001;
            const latRange = (maxLat - minLat) || 0.0001;

            const boxW = isLandscape ? (width * 0.25) : (width * 0.7);
            const boxH = isLandscape ? 240 : 180;

            const scale = Math.min(boxW / lonRange, boxH / latRange);

            const routeW = lonRange * scale;
            const routeH = latRange * scale;
            const offsetX = mapCX - routeW / 2;
            const offsetY = mapY - routeH / 2; // centered at mapY

            const project = (lon, lat) => ({
                x: offsetX + (lon - minLon) * scale,
                y: offsetY + (maxLat - lat) * scale // Y inversion
            });

            // Draw Pseudo Branch Routes (Map-like aesthetic)
            ctx.beginPath();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)'; // faint white/grey roads for map look
            ctx.lineWidth = isLandscape ? 3 : 2;
            const branchStep = Math.max(1, Math.floor(data.routeCoords.length / 25));
            for (let i = 0; i < data.routeCoords.length - 1; i += branchStep) {
                const p1 = project(data.routeCoords[i][0], data.routeCoords[i][1]);
                const p2 = project(data.routeCoords[i+1][0], data.routeCoords[i+1][1]);
                const dx = p2.x - p1.x;
                const dy = p2.y - p1.y;
                const dist = Math.sqrt(dx*dx + dy*dy);
                if (dist < 0.5) continue;
                
                const nx = -dy / dist;
                const ny = dx / dist;

                [1, -1].forEach(dir => {
                    // Randomly skip some branches so it feels organic
                    if (Math.random() > 0.3) {
                        let cx = p1.x;
                        let cy = p1.y;
                        ctx.moveTo(cx, cy);
                        let branchLen = 30 + Math.random() * 60;
                        let numSegments = 2 + Math.floor(Math.random() * 3);
                        let currentAngle = Math.atan2(ny * dir, nx * dir);
                        for(let j=0; j<numSegments; j++) {
                            // Turn 90 degrees or straight often, like a road network
                            let angleChange = (Math.random() > 0.5 ? 0 : (Math.random() > 0.5 ? Math.PI/2 : -Math.PI/2)) + (Math.random()-0.5)*0.2;
                            currentAngle += angleChange;
                            
                            cx += Math.cos(currentAngle) * (branchLen/numSegments);
                            cy += Math.sin(currentAngle) * (branchLen/numSegments);
                            ctx.lineTo(cx, cy);
                        }
                    }
                });
            }
            ctx.stroke();

            // Background glow to map (makes it feel integrated)
            ctx.beginPath();
            const startPGlow = project(data.routeCoords[0][0], data.routeCoords[0][1]);
            ctx.moveTo(startPGlow.x, startPGlow.y);
            for (let i = 1; i < data.routeCoords.length; i++) {
                const p = project(data.routeCoords[i][0], data.routeCoords[i][1]);
                ctx.lineTo(p.x, p.y);
            }
            ctx.strokeStyle = 'rgba(212, 175, 55, 0.05)';
            ctx.lineWidth = isLandscape ? 30 : 25;
            ctx.stroke();

            // Shadow Road Map
            ctx.beginPath();
            const startP = project(data.routeCoords[0][0], data.routeCoords[0][1]);
            ctx.moveTo(startP.x, startP.y);
            for (let i = 1; i < data.routeCoords.length; i++) {
                const p = project(data.routeCoords[i][0], data.routeCoords[i][1]);
                ctx.lineTo(p.x, p.y);
            }
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
            ctx.lineJoin = 'round';
            ctx.lineCap = 'round';
            ctx.lineWidth = isLandscape ? 12 : 10;
            ctx.stroke();

            // Distinct Gold Path
            ctx.beginPath();
            ctx.setLineDash([12, 10]);
            ctx.moveTo(startP.x, startP.y);
            for (let i = 1; i < data.routeCoords.length; i++) {
                const p = project(data.routeCoords[i][0], data.routeCoords[i][1]);
                ctx.lineTo(p.x, p.y);
            }
            ctx.strokeStyle = '#d4af37'; // Gold
            ctx.lineWidth = isLandscape ? 6 : 4;
            ctx.stroke();
            ctx.setLineDash([]);

            sX = startP.x;
            sY = startP.y;
            const endP = project(data.routeCoords[data.routeCoords.length - 1][0], data.routeCoords[data.routeCoords.length - 1][1]);
            eX = endP.x;
            eY = endP.y;

        } else {
            // Fallback Straight line if API was missing route coords
            ctx.beginPath();
            ctx.setLineDash([12, 10]);
            ctx.moveTo(sX, sY);
            ctx.lineTo(eX, eY);
            ctx.strokeStyle = '#d4af37'; 
            ctx.lineWidth = 4;
            ctx.stroke();
            ctx.setLineDash([]);
        }

        // Pointers
        drawRoutePin(ctx, sX, sY, '#8a1f1f'); 
        drawRoutePin(ctx, eX, eY, '#8a1f1f');

        // Location Texts (Bounds checked)
        ctx.font = isLandscape ? '700 22px "Inter", sans-serif' : '700 32px "Inter", sans-serif';
        ctx.fillStyle = '#f2ebd9'; // Off-white
        
        const maxTextWidth = isLandscape ? 220 : 250;

        const drawSafeText = (text, pinX, pinY) => {
            const margin = 50; // Safety boundary from canvas left edge
            const centerBarrier = isLandscape ? width * 0.38 : width - margin; // Barrier to stop overlapping center Rider layout

            let actualWidth = ctx.measureText(text).width;
            if (actualWidth > maxTextWidth) actualWidth = maxTextWidth;

            let drawX = pinX;
            
            // If the pin is physically placed where text half-width would bleed off canvas left margin
            if (drawX - actualWidth/2 < margin) {
                drawX = margin + actualWidth/2;
            }
            // If the pin is too close to the central text layout
            if (drawX + actualWidth/2 > centerBarrier) {
                drawX = centerBarrier - actualWidth/2;
            }

            ctx.textAlign = 'center';
            ctx.fillText(text, drawX, pinY, maxTextWidth);
        };

        drawSafeText(data.startPoint.toUpperCase(), sX, sY + (isLandscape ? 35 : 45));
        drawSafeText(data.endPoint.toUpperCase(), eX, eY - (isLandscape ? 20 : 25));

        // 5. Classic Double Pinstripe Border Overlay (RE Tank Style)
        const marginPos = 40;
        const innerMarginPos = 52;
        
        ctx.strokeStyle = '#d4af37'; // Outer Gold Stripe
        ctx.lineWidth = 4;
        ctx.strokeRect(marginPos, marginPos, width - marginPos * 2, height - marginPos * 2);

        ctx.strokeStyle = '#d4af37'; // Inner Thin Gold Stripe
        ctx.lineWidth = 1;
        ctx.strokeRect(innerMarginPos, innerMarginPos, width - innerMarginPos * 2, height - innerMarginPos * 2);
    }

    function drawRoutePin(ctx, x, y, color) {
        ctx.beginPath();
        ctx.arc(x, y, 14, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.shadowColor = 'rgba(0,0,0,0.5)';
        ctx.shadowBlur = 4;
        ctx.fill();
        
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fillStyle = '#d4af37'; // gold inner pin
        ctx.fill();
    }
});
