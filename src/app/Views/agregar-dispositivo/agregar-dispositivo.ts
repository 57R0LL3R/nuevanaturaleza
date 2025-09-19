import { Component, OnInit, inject, forwardRef, Inject, Optional } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, FormArray, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatCardModule } from '@angular/material/card';
import { MatDividerModule } from '@angular/material/divider';
import { BehaviorSubject, Observable, map, startWith, switchMap } from 'rxjs';

import { Dispositivo } from '../../models/dispositivo.model';
import { TipoDispositivo } from '../../models/tipodispositivo.model';
import { TipoMedicion } from '../../models/tipomedicion.model';
import { TipoDispositivoService } from '../../services/tipodispositivos.service';
import { DispositivoService } from '../../services/dispositivos.service';
import { Actuador } from '../../models/actuador.model';
import { Sensor } from '../../models/sensor.model';
import { PuntoOptimo } from '../../models/puntoOptimo.model';
import { Accion } from '../../models/accion.model';
import { TipoMUnidadM } from '../../models/tipoMUnidadM.model';
import { AccionService } from '../../services/accion.service';
import { TipoMUnidadMService } from '../../services/tipoMUnidadM.service';
import { Marca } from '../../models/marca.model';
import { MarcaService } from '../../services/marcas.service';
import { EstadoDispositivoService } from '../../services/estadoDispositio.service';
import { SistemaService } from '../../services/sistemas.service';
import { Sistema } from '../../models/sistema.model';
import { EstadoDispositivo } from '../../models/estadoDispositivo.model';


@Component({
  selector: 'app-agregar-dispositivo',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatAutocompleteModule,
    MatDialogModule,
    MatCardModule,
    MatDividerModule,

  ],
  templateUrl: './agregar-dispositivo.html',
  styleUrl: './agregar-dispositivo.css'
})
export class AgregarDispositivo implements OnInit {


  constructor(
    @Optional() private dialogRef: MatDialogRef<AgregarDispositivo>,
    @Optional() @Inject(MAT_DIALOG_DATA) public data: any
  ) { }

  private fb = inject(FormBuilder);

  // servicios (inject)private sistemaSvc = inject(SistemaService);
  private sistemaSvc = inject(SistemaService);
  private estadoSvc = inject(EstadoDispositivoService);
  private tipoSvc = inject(TipoDispositivoService);
  private tipoMsvc = inject(TipoMUnidadMService);
  private accionSvc = inject(AccionService);
  private marcaSvc = inject(MarcaService);
  private dispSvc = inject(DispositivoService);
  // si se abre como dialog, podemos recibir ref (opcional)
  //dialogRef = inject(MatDialogRef, { optional: true });


  marcasList: Marca[];
  // datos como observables
  tipos$!: Observable<TipoDispositivo[]>;
  tipoMUnidades$!: Observable<TipoMUnidadM[]>
  accionesSubject = new BehaviorSubject<Accion[]>([])
  acciones$!: Observable<Accion[]>;
  sistemaSubject = new BehaviorSubject<Sistema[]>([])
  sistemas$: Observable<Sistema[]> = this.sistemaSubject.asObservable();  // ajusta con tu modelo
  estadosSubject = new BehaviorSubject<EstadoDispositivo[]>([])
  estados$: Observable<EstadoDispositivo[]> = this.estadosSubject.asObservable();

  // autocomplete marcas
  marcasFiltered$!: Observable<Marca[]>;

  // cache local (también puedes usar async pipe en template)
  allTipoMUnidades: TipoMUnidadM[] = [];

  loading = false;
  errorMsg = '';

  //esta en modo edicion
  isEditMode = false;

  
  form = this.fb.group({
    idDispositivo:['', Validators.required],
    nombre: ['', Validators.required],
    sn: ['', Validators.required],
    descripcion: [''],
    image: [''],
    idTipoDispositivo: ['', Validators.required],
    idMarca: [null as string | Marca | null],
    sensors: this.fb.array([]),
    actuadores: this.fb.array([]),
    idSistema: ['', Validators.required],
    idEstadoDispositivo: ['', Validators.required]
  });
  ngOnInit(): void {

    /*if (this.data?.dispositivo) {
      this.isEditMode = true;
      this.form.patchValue(this.data.dispositivo);
    }*/








    // cargar listas como observables (sin suscribir en componente)
    this.tipos$ = this.tipoSvc.obtenerTiposDispositivo(); // Observable<TipoDispositivo[]>
    this.tipoMUnidades$ = this.tipoMsvc.getTipoMUnidadMs();
    this.acciones$ = this.accionSvc.getAcciones();

    this.sistemaSvc.obtenerSistemas().subscribe(xs => { this.sistemaSubject.next(xs) });
    this.estadoSvc.getEstadoDispositivoes().subscribe(xs => { this.estadosSubject.next(xs) });
    // cache de tipoMUnidades para filtrados
    this.tipoMUnidades$.subscribe(xs => this.allTipoMUnidades = xs || []);
    this.marcaSvc.obtenerMarcas().subscribe(ms => {
      this.marcasList = ms
    })  
    // marcas: autocomplete -> escuchamos valueChanges del control idMarca
    this.marcasFiltered$ = this.form.get('idMarca')!.valueChanges.pipe(
      startWith(''),
      map((value:null|Marca|string) => {
        const term = typeof value === 'string' ? value.toLowerCase() : value?.nombre?.toLowerCase() ?? '';
        return this.marcasList?.filter(m => m.nombre.toLowerCase().includes(term));
      })
    );




    // cuando cambia el tipo de dispositivo, limpiar arrays
    this.form.get('idTipoDispositivo')!.valueChanges.subscribe((_: any) => {
      this.clearArrays();
    });
    

    this.cargarDatos()
  }

  // ---------- FormArray getters ----------
  get sensors(): FormArray { return this.form.get('sensors') as FormArray; }
  get actuadores(): FormArray { return this.form.get('actuadores') as FormArray; }

  // ---------- agregar / eliminar ----------
  addSensor() {
    const g = this.fb.group({ // primer combobox (tipo medición)
      idTipoMedicion:['', Validators.required],
      idTipoMUnidadM: ['', Validators.required],   // segundo combobox (id tipoMUnidadM)
      valorMin: [null, Validators.required],
      valorMax: [null, Validators.required]
    });
    this.sensors.push(g);
    // visualmente los nuevos aparecerán arriba vía CSS (column-reverse)
  }
  removeSensor(i: number) { this.sensors.removeAt(i); }

  addActuador() {
    const g = this.fb.group({
      idAccionAct: ['', Validators.required],
      on: ['', Validators.required],
      off: ['', Validators.required]
    });
    this.actuadores.push(g);
  }
  removeActuador(i: number) { this.actuadores.removeAt(i); }

  // ---------- utilidades para opciones de unidad por sensor ----------
  getUnidadOptionsForSensorIndex(i: number): TipoMUnidadM[] {
    const g = this.sensors.at(i) as FormGroup;
    const idTipoMed = g?.get('idTipoMedicion')?.value;
    if (!idTipoMed) return [];
    return this.allTipoMUnidades.filter(x => x.idTipoMedicion === idTipoMed);
  }

  // ---------- helpers de modo (usa el nombre por defecto; cámbialo si tienes una propiedad en backend) ----------
  // Dado que trabajas con servicios existentes, en tu API tal vez tengas una propiedad que identifique si es sensor o actuador.
  // Aquí uso nombre como ejemplo.
  isSensorMode(tiposList: TipoDispositivo[] | null): boolean {
    const id = this.form.get('idTipoDispositivo')!.value;
    if (!id || !tiposList) return false;
    const t = tiposList.find(x => x.idTipoDispositivo === id);
    return !!t && (t.nombre?.toLowerCase().includes('sensor'));
  }
  isActuatorMode(tiposList: TipoDispositivo[] | null): boolean {
    const id = this.form.get('idTipoDispositivo')!.value;
    if (!id || !tiposList) return false;
    const t = tiposList.find(x => x.idTipoDispositivo === id);
    return !!t && (t.nombre?.toLowerCase().includes('actuador'));
  }

  // ---------- Guardar ----------
  save(): void {
    console.log(this.form.value)
    if (this.form.invalid) {
      console.log('form invalid')
      this.form.markAllAsTouched();
      return;
    }
    this.loading = true;
    this.errorMsg = '';

    const val = this.form.value;

    // Mapear sensores: cada sensor -> Sensor + puntoOptimo[]
    const sensorsPayload: Sensor[] = (val.sensors || []).map((s: any) => {
      const punto: PuntoOptimo = {
        idTipoMunidadM: s.idTipoMUnidadM,
        valorMin: +s.valorMin,
        valorMax: +s.valorMax
      };
      return {
        idTipoMUnidadM: s.idTipoMUnidadM,
        medicions: [],
        puntoOptimos: [punto]
      } as Sensor;
    });

    const actuadoresPayload: Actuador[] = (val.actuadores || []).map((a: any) => ({
      idAccionAct: a.idAccionAct,
      on: a.on,
      off: a.off
    }));

    const payload: Dispositivo = {
      nombre: val.nombre!, // ⚡ aseguramos que no es null
      sn: val.sn!,
      descripcion: val.descripcion ?? undefined,
      image: val.image ?? undefined,
      idTipoDispositivo: val.idTipoDispositivo ?? undefined,
      sensors: sensorsPayload.length ? sensorsPayload : undefined,
      actuadores: actuadoresPayload.length ? actuadoresPayload : undefined,
      idSistema: val.idSistema ?? undefined,                    // 👈 nuevo
      idEstadoDispositivo: val.idEstadoDispositivo ?? undefined
    };

    // Manejo idMarca / marca: si el control idMarca tiene un objeto Marca seleccionada,
    // mandamos idMarca. Si no, si el usuario escribió texto (y no existe id), mandamos marca:{idMarca: null, nombre: texto}
    const idMarcaVal = val.idMarca;
    if (idMarcaVal && typeof idMarcaVal === 'object') {
      // caso: seleccionó una Marca existente
      payload['idMarca'] = idMarcaVal.idMarca;
    } else if (idMarcaVal && typeof idMarcaVal === 'string' && idMarcaVal.trim()) {
      // caso: escribió una marca nueva
      payload['idMarcaNavigation'] = { idMarca: undefined, nombre: idMarcaVal.trim() } as Marca;
    }
    console.log(payload)
    // Llamada al servicio (sin suscribir arriba, pero aquí necesitamos ejecutar)
    // usando subscribe porque es la acción final; puedes transformar con lastValueFrom si quieres promesas.
    if(this.data){
      if(this.data.dispositivo){
        payload['idDispositivo'] = this.data.dispositivo.idDispositivo;
    if(val.sensors?.length as number >this.data.dispositivo.sensors?.length){
      console.log("nuevos sensors",val.sensors)
    }else if(val.actuadores?.length as number >this.data.dispositivo.actuadores?.length){
      
      console.log("nuevos actuators",val.actuadores)
    }
    this.dispSvc.updateDispositivo(payload).subscribe((data)=>{
        // si estamos en un dialog, cerrarlo con resultado
        this.dialogRef?.close(true);
        // si no, limpiar form
        this.form.reset();
        this.clearArrays();
        console.log(data)

        this.loading = false;
      
    });

      }else{
        
    this.dispSvc.createDispositivo(payload).subscribe((data)=>{
        // si estamos en un dialog, cerrarlo con resultado
        this.dialogRef?.close(true);
        // si no, limpiar form
        this.form.reset();
        this.clearArrays();
        console.log(data)

        this.loading = false;
      
    });}

    }
  }

  clearArrays() {
    while (this.sensors.length) this.sensors.removeAt(0);
    while (this.actuadores.length) this.actuadores.removeAt(0);
  }



cargarDatos() {

  if (this.data) {
    const d:Dispositivo=this.data.dispositivo;
    // primero los simples
    this.form.patchValue({
      idDispositivo:d.idDispositivo,
      nombre: d.nombre,
      sn: d.sn,
      descripcion: d.descripcion,
      image: d.image,
      idTipoDispositivo: d.idTipoDispositivo,
      idMarca: d.idMarca,
      idSistema: d.idSistema,
      idEstadoDispositivo: d.idEstadoDispositivo
    });

    // luego arrays
    if(d.sensors){
      d.sensors.forEach((sen:Sensor) => {
        
        const g = this.fb.group({
          
          idTipoMedicion: [sen.idTipoMUnidadMNavigation?.idTipoMedicion],
          idTipoMUnidadM: [sen.idTipoMUnidadM, Validators.required],
          valorMin: [sen.puntoOptimos?sen.puntoOptimos.length>0?sen.puntoOptimos[sen.puntoOptimos.length-1].valorMin:0:0],
          valorMax: [sen.puntoOptimos?sen.puntoOptimos.length>0?sen.puntoOptimos[sen.puntoOptimos.length-1].valorMax:0:0]
        });
        this.sensors.push(g);
      });
    }
    if(d.actuadores){
      d.actuadores.forEach((act:Actuador) => {
        const g = this.fb.group({
          idAccionAct: [act.idAccionAct, Validators.required],
          on: [act.on, Validators.required],
          off: [act.off, Validators.required]
        });
        this.actuadores.push(g);
      });
    }
  }
  
    console.log("FORM VALUE::");
    console.log(this.form.value);
}











  // display function para el autocomplete (muestra nombre cuando se selecciona un objeto Marca)
  displayMarcaFn(m?: Marca) {
    return m ? m.nombre : '';
  }

  // función para cerrar (cuando se use como diálogo)
  close() {
    this.dialogRef?.close(false);
  }
}

