/**
 * ============================================================================
 * app.js — Encargos China (Frontend V1)
 * ----------------------------------------------------------------------------
 * JavaScript moderno, sin frameworks ni librerías externas.
 *
 * Contenido:
 *   1. Utilidades generales (landing: reveal on scroll, menú mobile, FAQ, scroll)
 *   2. Normalización de WhatsApp (misma lógica que el backend, ver Módulo 2)
 *   3. Validaciones de formulario
 *   4. Persistencia de borrador (localStorage) — sobrevive a un refresh
 *   5. Motor de la app de encargos (pasos, progreso, dropzone, envío simulado)
 *
 * NOTA DE INTEGRACIÓN: la función enviarEncargoAlBackend() está aislada a
 * propósito. Hoy simula el envío; cuando el Módulo 2 (backend) esté
 * desplegado como Web App, esta es la única función que hay que reemplazar
 * por un fetch real a la URL del Web App con action=crearEncargo.
 * ============================================================================
 */

(function () {
  'use strict';

  /* ==========================================================================
     1. LANDING: utilidades generales
     ========================================================================== */

  // ---- Reveal on scroll ----
  function inicializarReveal() {
    const elementos = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window) || elementos.length === 0) {
      elementos.forEach(function (el) { el.classList.add('is-visible'); });
      return;
    }
    const observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -60px 0px' });
    elementos.forEach(function (el) { observer.observe(el); });
  }

  // ---- Menú mobile ----
  function inicializarMenuMobile() {
    const boton = document.querySelector('.js-menu-toggle');
    const menu = document.querySelector('.js-menu-mobile');
    if (!boton || !menu) return;

    boton.addEventListener('click', function () {
      const abierto = menu.classList.toggle('is-open');
      boton.setAttribute('aria-expanded', abierto ? 'true' : 'false');
    });

    menu.querySelectorAll('a, button').forEach(function (el) {
      el.addEventListener('click', function () {
        menu.classList.remove('is-open');
        boton.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // ---- FAQ accordion ----
  function inicializarFAQ() {
    const preguntas = document.querySelectorAll('.faq-item__question');
    preguntas.forEach(function (boton) {
      const item = boton.closest('.faq-item');
      const respuesta = item.querySelector('.faq-item__answer');

      boton.addEventListener('click', function () {
        const estaAbierto = boton.getAttribute('aria-expanded') === 'true';

        // Cierra las demás (comportamiento de acordeón clásico).
        preguntas.forEach(function (otroBoton) {
          if (otroBoton === boton) return;
          otroBoton.setAttribute('aria-expanded', 'false');
          otroBoton.closest('.faq-item').querySelector('.faq-item__answer').style.maxHeight = null;
        });

        if (estaAbierto) {
          boton.setAttribute('aria-expanded', 'false');
          respuesta.style.maxHeight = null;
        } else {
          boton.setAttribute('aria-expanded', 'true');
          respuesta.style.maxHeight = respuesta.scrollHeight + 'px';
        }
      });
    });
  }

  /* ==========================================================================
     2. Normalización de WhatsApp (espejo de la lógica del backend)
     ========================================================================== */

  function normalizarWhatsapp(raw) {
    if (!raw) return null;
    const soloDigitos = String(raw).replace(/\D/g, '');
    let base;

    if (soloDigitos.startsWith('549')) {
      base = soloDigitos.substring(3);
    } else if (soloDigitos.startsWith('54')) {
      const resto = soloDigitos.substring(2);
      base = resto.startsWith('9') ? resto.substring(1) : resto;
    } else if (soloDigitos.startsWith('0')) {
      base = quitarPrefijo15(soloDigitos.substring(1));
    } else {
      base = quitarPrefijo15(soloDigitos);
    }

    if (!base || base.length !== 10) return null;
    return '+549' + base;
  }

  function quitarPrefijo15(local) {
    if (local.length === 10) return local;
    for (let largoArea = 2; largoArea <= 4; largoArea++) {
      if (local.length >= largoArea + 2 && local.substr(largoArea, 2) === '15') {
        const candidato = local.substring(0, largoArea) + local.substring(largoArea + 2);
        if (candidato.length === 10) return candidato;
      }
    }
    return local;
  }

  /* ==========================================================================
     3. Validaciones del formulario de encargo
     ========================================================================== */

  const VALIDADORES = {
    nombre: function (v) {
      const limpio = (v || '').trim();
      if (limpio.length < 2 || limpio.length > 40) return 'Ingresá un nombre válido (2 a 40 caracteres).';
      return null;
    },
    apellido: function (v) {
      const limpio = (v || '').trim();
      if (limpio.length < 2 || limpio.length > 40) return 'Ingresá un apellido válido (2 a 40 caracteres).';
      return null;
    },
    whatsapp: function (v) {
      if (!normalizarWhatsapp(v)) return 'Revisá el número: no lo reconocemos como un WhatsApp argentino válido.';
      return null;
    },
    instagram: function (v) {
      if (!v) return null;
      if (!/^@?[a-zA-Z0-9._]{1,30}$/.test(v)) return 'El usuario de Instagram tiene caracteres no válidos.';
      return null;
    },
    producto: function (v) {
      const limpio = (v || '').trim();
      if (limpio.length < 3 || limpio.length > 80) return 'Contanos qué producto querés (3 a 80 caracteres).';
      return null;
    },
    marca: function (v, datos) {
      if (!v) return 'Seleccioná una marca.';
      if (v === '__otra' && !(datos.marca_otra || '').trim()) return 'Escribí el nombre de la marca.';
      return null;
    },
    color: function (v, datos) {
      if (!v) return 'Seleccioná un color.';
      if (v === '__otro' && !(datos.color_otro || '').trim()) return 'Escribí el color.';
      return null;
    },
    talle: function (v) {
      if (!v) return 'Seleccioná un talle.';
      return null;
    },
    cantidad: function (v) {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 1 || n > 10) return 'La cantidad debe ser un número entero entre 1 y 10.';
      return null;
    },
    fotoReferencia: function (v, datos) {
      // Campo opcional: si no se adjuntó nada, no es un error.
      return null;
    },
    metodoPago: function (v, datos) {
      if (!v) return 'Seleccioná un método de pago.';
      if (v === '__otro' && !(datos.metodoPago_otro || '').trim()) return 'Contanos qué método de pago usaste.';
      return null;
    },
    comprobante: function (v, datos) {
      if (!datos.__archivo) return 'Adjuntá la captura de la seña.';
      return null;
    },
    confirma: function (v) {
      if (!v) return 'Confirmá que revisaste los datos antes de enviar.';
      return null;
    }
  };

  const CAMPOS_POR_PASO = {
    1: ['nombre', 'apellido', 'whatsapp', 'instagram'],
    2: ['producto', 'marca', 'color', 'talle', 'cantidad'],
    3: ['metodoPago', 'comprobante'],
    4: ['confirma']
  };

  /* ==========================================================================
     4. Persistencia de borrador (localStorage)
     ========================================================================== */

  const CLAVE_BORRADOR = 'encargo_draft_v1';
  let guardarBorradorTimeout = null;

  function generarId(prefijo) {
    const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let sufijo = '';
    for (let i = 0; i < 4; i++) sufijo += alfabeto.charAt(Math.floor(Math.random() * alfabeto.length));
    const fecha = new Date();
    const y = fecha.getFullYear();
    const m = String(fecha.getMonth() + 1).padStart(2, '0');
    const d = String(fecha.getDate()).padStart(2, '0');
    return prefijo + '-' + y + m + d + '-' + sufijo;
  }

  function leerBorrador() {
    try {
      const raw = localStorage.getItem(CLAVE_BORRADOR);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function guardarBorradorInmediato(estado) {
    try {
      localStorage.setItem(CLAVE_BORRADOR, JSON.stringify(estado));
    } catch (e) {
      // localStorage lleno o no disponible: no se bloquea la experiencia,
      // simplemente no persiste (el usuario podría perder el borrador ante
      // un refresh, pero puede seguir completando el formulario con normalidad).
      console.warn('No se pudo guardar el borrador localmente:', e);
    }
  }

  function guardarBorrador(estado) {
    clearTimeout(guardarBorradorTimeout);
    guardarBorradorTimeout = setTimeout(function () {
      guardarBorradorInmediato(estado);
      mostrarIndicadorGuardado();
    }, 400);
  }

  function borrarBorrador() {
    try { localStorage.removeItem(CLAVE_BORRADOR); } catch (e) { /* no crítico */ }
  }

  function mostrarIndicadorGuardado() {
    const indicador = document.querySelector('.js-save-indicator');
    if (!indicador) return;
    indicador.classList.add('is-visible');
  }

  /* ==========================================================================
     5. Motor de la app de encargos
     ========================================================================== */

  const TOTAL_PASOS = 4;

  const estadoApp = {
    idEncargo: null,
    pasoActual: 1,
    datos: {},
    archivo: null, // { nombre, dataUrl } — comprobante de la seña (obligatorio)
    archivoReferencia: null // { nombre, dataUrl } — foto de referencia del producto (opcional)
  };

  let elementos = {};

  function cachearElementos() {
    elementos = {
      overlay: document.querySelector('.js-app-overlay'),
      form: document.querySelector('.js-form'),
      progressFill: document.querySelector('.js-progress-fill'),
      progressSteps: document.querySelectorAll('.js-progress-steps .progress__step'),
      botonAtras: document.querySelector('.js-paso-atras'),
      botonSiguiente: document.querySelector('.js-paso-siguiente'),
      botonConfirmar: document.querySelector('.js-paso-confirmar'),
      botonConfirmarLabel: document.querySelector('.js-btn-confirmar-label'),
      spinner: document.querySelector('.js-btn-spinner'),
      resumen: document.querySelector('.js-summary'),
      formSuccess: document.querySelector('.js-form-success'),
      encargoIdEl: document.querySelector('.js-encargo-id'),
      draftBanner: document.querySelector('.js-draft-banner'),
      comentariosCount: document.querySelector('.js-comentarios-count')
    };
  }

  function abrirApp(reanudando) {
    document.body.style.overflow = 'hidden';
    elementos.overlay.classList.add('is-open');
    elementos.overlay.setAttribute('aria-hidden', 'false');
    elementos.overlay.removeAttribute('data-hide-footer');

    if (!reanudando) {
      estadoApp.idEncargo = generarId('ENC');
      estadoApp.pasoActual = 1;
      estadoApp.datos = {};
      estadoApp.archivo = null;
      estadoApp.archivoReferencia = null;
      elementos.form.reset();
      limpiarErrores();
      resetearDropzoneUI(DROPZONE_COMPROBANTE);
      resetearDropzoneUI(DROPZONE_REFERENCIA);
    }

    irAlPaso(estadoApp.pasoActual, true);
  }

  function cerrarApp() {
    document.body.style.overflow = '';
    elementos.overlay.classList.remove('is-open');
    elementos.overlay.setAttribute('aria-hidden', 'true');
  }

  function irAlPaso(numero, sinAnimacionEntrada) {
    estadoApp.pasoActual = numero;

    document.querySelectorAll('.form-step[data-step]').forEach(function (seccion) {
      const esEsteSeccion = seccion.dataset.step === String(numero);
      seccion.classList.toggle('is-active', esEsteSeccion);
    });

    actualizarProgreso(numero);
    actualizarBotonesNavegacion(numero);

    if (numero === 4) {
      renderizarResumen();
    }

    if (!sinAnimacionEntrada) {
      elementos.overlay.querySelector('.app-body').scrollTop = 0;
    }
  }

  function actualizarProgreso(numero) {
    const porcentaje = (numero / TOTAL_PASOS) * 100;
    elementos.progressFill.style.width = porcentaje + '%';

    elementos.progressSteps.forEach(function (paso) {
      const n = Number(paso.dataset.step);
      paso.classList.toggle('is-active', n === numero);
      paso.classList.toggle('is-done', n < numero);
    });
  }

  function actualizarBotonesNavegacion(numero) {
    elementos.botonAtras.hidden = numero === 1;
    elementos.botonSiguiente.hidden = numero === 4;
    elementos.botonConfirmar.hidden = numero !== 4;
  }

  function recolectarDatosDelPaso(numero) {
    const seccion = document.querySelector('.form-step[data-step="' + numero + '"]');
    const campos = seccion.querySelectorAll('input, select, textarea');
    campos.forEach(function (campo) {
      if (campo.type === 'checkbox') {
        estadoApp.datos[campo.name] = campo.checked;
      } else {
        estadoApp.datos[campo.name] = campo.value;
      }
    });
  }

  function validarPaso(numero) {
    recolectarDatosDelPaso(numero);
    limpiarErrores();

    const camposAValidar = CAMPOS_POR_PASO[numero] || [];
    let primerCampoInvalido = null;
    let huboError = false;

    camposAValidar.forEach(function (nombreCampo) {
      const validador = VALIDADORES[nombreCampo];
      if (!validador) return;

      const valor = estadoApp.datos[nombreCampo];
      const mensajeError = validador(valor, estadoApp.datos);

      if (mensajeError) {
        huboError = true;
        mostrarError(nombreCampo, mensajeError);
        if (!primerCampoInvalido) primerCampoInvalido = nombreCampo;
      }
    });

    if (huboError && primerCampoInvalido) {
      const campoEl = document.querySelector('[name="' + primerCampoInvalido + '"]');
      if (campoEl) campoEl.focus({ preventScroll: false });
    }

    return !huboError;
  }

  function mostrarError(nombreCampo, mensaje) {
    const errorEl = document.querySelector('[data-error-for="' + nombreCampo + '"]');
    if (!errorEl) return;
    errorEl.textContent = mensaje;
    const contenedorCampo = errorEl.closest('.field');
    if (contenedorCampo) contenedorCampo.classList.add('has-error');
  }

  function limpiarErrores() {
    document.querySelectorAll('.field__error').forEach(function (el) { el.textContent = ''; });
    document.querySelectorAll('.field.has-error').forEach(function (el) { el.classList.remove('has-error'); });
  }

  function renderizarResumen() {
    const d = estadoApp.datos;
    const marca = d.marca === '__otra' ? d.marca_otra : d.marca;
    const color = d.color === '__otro' ? d.color_otro : d.color;
    const metodoPago = d.metodoPago === '__otro' ? d.metodoPago_otro : d.metodoPago;

    const filas = [
      ['Nombre', (d.nombre || '') + ' ' + (d.apellido || '')],
      ['WhatsApp', normalizarWhatsapp(d.whatsapp) || d.whatsapp || '—'],
      ['Producto', d.producto || '—'],
      ['Marca / Color / Talle', [marca, color, d.talle].filter(Boolean).join(' · ')],
      ['Cantidad', d.cantidad || '1'],
      ['Foto de referencia', estadoApp.archivoReferencia ? estadoApp.archivoReferencia.nombre : 'No adjuntada'],
      ['Método de pago', metodoPago || '—'],
      ['Comprobante', estadoApp.archivo ? estadoApp.archivo.nombre : 'Sin adjuntar']
    ];

    elementos.resumen.innerHTML = filas.map(function (fila) {
      return '<div class="summary__row"><span>' + fila[0] + '</span><span>' + escaparHtml(String(fila[1])) + '</span></div>';
    }).join('');
  }

  function escaparHtml(texto) {
    const div = document.createElement('div');
    div.textContent = texto;
    return div.innerHTML;
  }

  /* ---------- Navegación entre pasos ---------- */

  function irAlSiguientePaso() {
    if (!validarPaso(estadoApp.pasoActual)) return;
    guardarBorrador(construirEstadoParaGuardar());
    if (estadoApp.pasoActual < TOTAL_PASOS) {
      irAlPaso(estadoApp.pasoActual + 1);
    }
  }

  function irAlPasoAnterior() {
    if (estadoApp.pasoActual > 1) {
      irAlPaso(estadoApp.pasoActual - 1);
    }
  }

  function construirEstadoParaGuardar() {
    return {
      idEncargo: estadoApp.idEncargo,
      pasoActual: estadoApp.pasoActual,
      datos: estadoApp.datos,
      archivo: estadoApp.archivo,
      archivoReferencia: estadoApp.archivoReferencia,
      guardadoEn: new Date().toISOString()
    };
  }

  /* ---------- Envío final ---------- */

  function confirmarEncargo() {
    if (!validarPaso(4)) return;

    elementos.botonConfirmar.disabled = true;
    elementos.botonConfirmarLabel.textContent = 'Enviando tu encargo...';
    elementos.spinner.hidden = false;

    const payload = Object.assign({}, estadoApp.datos, {
      idEncargo: estadoApp.idEncargo,
      comprobantePago: estadoApp.archivo ? estadoApp.archivo.dataUrl : '',
      fotoReferencia: estadoApp.archivoReferencia ? estadoApp.archivoReferencia.dataUrl : ''
    });

    enviarEncargoAlBackend(payload)
      .then(function (respuesta) {
        borrarBorrador();
        mostrarPantallaExito(respuesta.idEncargo || estadoApp.idEncargo);
      })
      .catch(function (error) {
        elementos.botonConfirmar.disabled = false;
        elementos.botonConfirmarLabel.textContent = 'Confirmar Encargo';
        elementos.spinner.hidden = true;
        mostrarError('confirma', error.message || 'No pudimos enviar tu encargo. Tus datos siguen guardados, probá de nuevo.');
      });
  }

  /**
   * Punto único de integración con el backend (Módulo 2 - Apps Script).
   * Hoy simula el envío con una demora artificial. Para conectar el backend
   * real, reemplazar el cuerpo de esta función por:
   *
   *   return fetch(URL_WEBAPP, {
   *     method: 'POST',
   *     body: JSON.stringify(Object.assign({ action: 'crearEncargo', operationId: crypto.randomUUID() }, payload))
   *   }).then(function (r) { return r.json(); }).then(function (r) {
   *     if (!r.success) throw new Error(r.error);
   *     return r.data;
   *   });
   *
   * @param {Object} payload
   * @return {Promise<{idEncargo: string}>}
   */
  function enviarEncargoAlBackend(payload) {
    return new Promise(function (resolve) {
      setTimeout(function () {
        resolve({ idEncargo: payload.idEncargo });
      }, 1200);
    });
  }

  function mostrarPantallaExito(idEncargo) {
    document.querySelectorAll('.form-step[data-step]').forEach(function (s) { s.classList.remove('is-active'); });
    elementos.formSuccess.classList.add('is-active');
    elementos.overlay.setAttribute('data-hide-footer', 'true');
    elementos.encargoIdEl.textContent = idEncargo;
    elementos.progressFill.style.width = '100%';
    elementos.progressSteps.forEach(function (paso) { paso.classList.add('is-done'); paso.classList.remove('is-active'); });
  }

  /* ---------- Dropzones (comprobante de seña + foto de referencia) ----------
     Se generaliza en una sola función parametrizable porque la app tiene DOS
     dropzones con comportamiento idéntico salvo por: los selectores de sus
     elementos, qué campo de error usan, qué tipos de archivo aceptan, y en
     qué propiedad de estadoApp guardan el resultado. */

  const DROPZONE_COMPROBANTE = {
    selectorBase: '.js-dropzone',
    selectorInput: '.js-dropzone-input',
    selectorContenido: '.js-dropzone-content',
    selectorPreview: '.js-dropzone-preview',
    selectorPreviewImg: '.js-dropzone-img',
    selectorPreviewNombre: '.js-dropzone-filename',
    selectorBotonReset: '.js-dropzone-reset',
    campoError: 'comprobante',
    tiposValidos: ['image/png', 'image/jpeg', 'application/pdf'],
    mensajeTipoInvalido: 'Solo se aceptan imágenes (JPG/PNG) o PDF.',
    propiedadEstado: 'archivo'
  };

  const DROPZONE_REFERENCIA = {
    selectorBase: '.js-dropzone-ref',
    selectorInput: '.js-dropzone-ref-input',
    selectorContenido: '.js-dropzone-ref-content',
    selectorPreview: '.js-dropzone-ref-preview',
    selectorPreviewImg: '.js-dropzone-ref-img',
    selectorPreviewNombre: '.js-dropzone-ref-filename',
    selectorBotonReset: '.js-dropzone-ref-reset',
    campoError: 'fotoReferencia',
    tiposValidos: ['image/png', 'image/jpeg', 'image/webp'],
    mensajeTipoInvalido: 'Solo se aceptan imágenes (JPG, PNG o WEBP).',
    propiedadEstado: 'archivoReferencia'
  };

  function inicializarDropzone(config) {
    const dropzone = document.querySelector(config.selectorBase);
    const input = document.querySelector(config.selectorInput);
    const contenido = document.querySelector(config.selectorContenido);
    const preview = document.querySelector(config.selectorPreview);
    const previewImg = document.querySelector(config.selectorPreviewImg);
    const previewNombre = document.querySelector(config.selectorPreviewNombre);
    const botonReset = document.querySelector(config.selectorBotonReset);

    if (!dropzone) return;

    input.addEventListener('change', function () {
      if (input.files && input.files[0]) manejarArchivo(input.files[0]);
    });

    ['dragover', 'dragenter'].forEach(function (evt) {
      dropzone.addEventListener(evt, function (e) {
        e.preventDefault();
        dropzone.classList.add('is-dragover');
      });
    });
    ['dragleave', 'drop'].forEach(function (evt) {
      dropzone.addEventListener(evt, function (e) {
        e.preventDefault();
        dropzone.classList.remove('is-dragover');
      });
    });
    dropzone.addEventListener('drop', function (e) {
      const archivo = e.dataTransfer.files && e.dataTransfer.files[0];
      if (archivo) manejarArchivo(archivo);
    });

    botonReset.addEventListener('click', function (e) {
      e.stopPropagation();
      resetearDropzoneUI(config);
    });

    function manejarArchivo(archivo) {
      if (config.tiposValidos.indexOf(archivo.type) === -1) {
        mostrarError(config.campoError, config.mensajeTipoInvalido);
        return;
      }
      if (archivo.size > 5 * 1024 * 1024) {
        mostrarError(config.campoError, 'El archivo no puede superar los 5MB.');
        return;
      }

      const lector = new FileReader();
      lector.onload = function () {
        estadoApp[config.propiedadEstado] = { nombre: archivo.name, dataUrl: lector.result };
        contenido.hidden = true;
        preview.hidden = false;
        previewNombre.textContent = archivo.name;
        previewImg.src = archivo.type === 'application/pdf'
          ? 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" fill="%23E5E5EA"/></svg>'
          : lector.result;

        const errorEl = document.querySelector('[data-error-for="' + config.campoError + '"]');
        const contenedorCampo = errorEl ? errorEl.closest('.field') : null;
        if (contenedorCampo) contenedorCampo.classList.remove('has-error');

        guardarBorrador(construirEstadoParaGuardar());
      };
      lector.readAsDataURL(archivo);
    }
  }

  function resetearDropzoneUI(config) {
    estadoApp[config.propiedadEstado] = null;
    const contenido = document.querySelector(config.selectorContenido);
    const preview = document.querySelector(config.selectorPreview);
    const input = document.querySelector(config.selectorInput);
    if (contenido) contenido.hidden = false;
    if (preview) preview.hidden = true;
    if (input) input.value = '';
  }

  /* ---------- Selects con opción "Otro/a" ---------- */

  function inicializarSelectsConOtro() {
    const mapa = [
      { select: '#f-marca', input: '.js-otro-marca' },
      { select: '#f-color', input: '.js-otro-color' },
      { select: '#f-metodo-pago', input: '.js-otro-pago' }
    ];

    mapa.forEach(function (par) {
      const select = document.querySelector(par.select);
      const input = document.querySelector(par.input);
      if (!select || !input) return;

      select.addEventListener('change', function () {
        const esOtro = select.value === '__otra' || select.value === '__otro';
        input.hidden = !esOtro;
        if (esOtro) input.focus();
      });
    });
  }

  /* ---------- Stepper de cantidad ---------- */

  function inicializarStepper() {
    const input = document.querySelector('#f-cantidad');
    const botonMenos = document.querySelector('.js-cantidad-menos');
    const botonMas = document.querySelector('.js-cantidad-mas');
    if (!input || !botonMenos || !botonMas) return;

    botonMenos.addEventListener('click', function () {
      input.value = Math.max(1, Number(input.value) - 1);
    });
    botonMas.addEventListener('click', function () {
      input.value = Math.min(10, Number(input.value) + 1);
    });
  }

  /* ---------- Contador de comentarios ---------- */

  function inicializarContadorComentarios() {
    const textarea = document.querySelector('#f-comentarios');
    if (!textarea || !elementos.comentariosCount) return;
    textarea.addEventListener('input', function () {
      elementos.comentariosCount.textContent = String(textarea.value.length);
    });
  }

  /* ---------- Autosave general (cualquier input dentro del form) ---------- */

  function inicializarAutosave() {
    elementos.form.addEventListener('input', function () {
      recolectarDatosDelPaso(estadoApp.pasoActual);
      guardarBorrador(construirEstadoParaGuardar());
    });
  }

  /* ---------- Banner de "continuar borrador" ---------- */

  function inicializarBannerBorrador() {
    const borrador = leerBorrador();
    if (!borrador || !borrador.datos || Object.keys(borrador.datos).length === 0) return;

    elementos.draftBanner.hidden = false;

    document.querySelector('.js-draft-continuar').addEventListener('click', function () {
      restaurarBorrador(borrador);
      elementos.draftBanner.hidden = true;
      abrirApp(true);
    });

    document.querySelector('.js-draft-descartar').addEventListener('click', function () {
      borrarBorrador();
      elementos.draftBanner.hidden = true;
    });
  }

  function restaurarBorrador(borrador) {
    estadoApp.idEncargo = borrador.idEncargo || generarId('ENC');
    estadoApp.pasoActual = borrador.pasoActual || 1;
    estadoApp.datos = borrador.datos || {};
    estadoApp.archivo = borrador.archivo || null;
    estadoApp.archivoReferencia = borrador.archivoReferencia || null;

    Object.keys(estadoApp.datos).forEach(function (nombreCampo) {
      const campoEl = elementos.form.querySelector('[name="' + nombreCampo + '"]');
      if (!campoEl) return;
      if (campoEl.type === 'checkbox') {
        campoEl.checked = !!estadoApp.datos[nombreCampo];
      } else {
        campoEl.value = estadoApp.datos[nombreCampo];
      }
    });

    // Restaurar visibilidad de campos "otro" si correspondía.
    ['marca', 'color', 'metodoPago'].forEach(function (campo) {
      const valor = estadoApp.datos[campo];
      if (valor === '__otra' || valor === '__otro') {
        const inputOtro = elementos.form.querySelector('[name="' + campo + '_otro"]');
        if (inputOtro) inputOtro.hidden = false;
      }
    });

    if (elementos.comentariosCount && estadoApp.datos.comentarios) {
      elementos.comentariosCount.textContent = String(estadoApp.datos.comentarios.length);
    }

    _restaurarPreviewDropzone_(DROPZONE_COMPROBANTE, estadoApp.archivo);
    _restaurarPreviewDropzone_(DROPZONE_REFERENCIA, estadoApp.archivoReferencia);

    mostrarIndicadorGuardado();
  }

  /** @private */
  function _restaurarPreviewDropzone_(config, archivo) {
    if (!archivo) return;
    const contenido = document.querySelector(config.selectorContenido);
    const preview = document.querySelector(config.selectorPreview);
    const previewImg = document.querySelector(config.selectorPreviewImg);
    const previewNombre = document.querySelector(config.selectorPreviewNombre);
    if (contenido && preview) {
      contenido.hidden = true;
      preview.hidden = false;
      previewImg.src = archivo.dataUrl;
      previewNombre.textContent = archivo.nombre;
    }
  }

  /* ---------- Listeners de apertura/cierre/navegación de la app ---------- */

  function inicializarBotonesGlobales() {
    document.querySelectorAll('.js-abrir-app').forEach(function (btn) {
      btn.addEventListener('click', function () { abrirApp(false); });
    });
    document.querySelectorAll('.js-cerrar-app').forEach(function (btn) {
      btn.addEventListener('click', cerrarApp);
    });

    elementos.botonSiguiente.addEventListener('click', irAlSiguientePaso);
    elementos.botonAtras.addEventListener('click', irAlPasoAnterior);
    elementos.botonConfirmar.addEventListener('click', confirmarEncargo);

    document.querySelector('.js-ver-seguimiento').addEventListener('click', function () {
      // El Módulo de seguimiento (portal cliente) se conecta en una fase
      // posterior; por ahora, se informa el estado en el propio flujo.
      alert('Tu panel de seguimiento va a estar disponible apenas conectemos el backend. ¡Gracias por tu encargo!');
      cerrarApp();
    });

    // Cerrar con la tecla Escape.
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && elementos.overlay.classList.contains('is-open')) {
        cerrarApp();
      }
    });
  }

  /* ==========================================================================
     Inicialización general
     ========================================================================== */

  document.addEventListener('DOMContentLoaded', function () {
    cachearElementos();

    inicializarReveal();
    inicializarMenuMobile();
    inicializarFAQ();

    inicializarDropzone(DROPZONE_COMPROBANTE);
    inicializarDropzone(DROPZONE_REFERENCIA);
    inicializarSelectsConOtro();
    inicializarStepper();
    inicializarContadorComentarios();
    inicializarAutosave();
    inicializarBotonesGlobales();
    inicializarBannerBorrador();

    irAlPaso(1, true);
  });

})();
