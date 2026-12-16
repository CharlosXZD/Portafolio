// gs_api.cpp: a thin C interface over the original Gravity Sandbox physics.
//
// body.cpp, physics.cpp and simulation.cpp in this folder are unmodified copies from
// https://github.com/CharlosXZD/ECE270_Gravity_Sandbox (CC BY-NC 4.0, see LICENSE).
// This file only does what ofApp.cpp does around them (build the solar system, step it,
// keep the trails, reset the energy baseline after an edit) so a web page can call it.
// All drawing, mouse and keyboard handling lives in GravitySandbox.jsx.

#include <emscripten/emscripten.h>
#include <math.h>
#include "simulation.h"
#include "physics.h"

static simulation sim;
static float E0 = 0;
static float L0 = 0;

static void rebase(){
	E0 = sim.totalEnergy();
	L0 = sim.angularMomentum();
}

extern "C" {

// Same system as ofApp::resetAll / softReset.
EMSCRIPTEN_KEEPALIVE void gs_reset(){
	sim.n = 0;
	sim.method = 2;
	sim.time = 0;

	sim.addBody("Sun", 1 , 0 , 0);
	sim.addBody("Mercury", 1.66e-7,   0.387, 0.4 + 1.9 * 0);
	sim.addBody("Venus",   2.447e-6,  0.723, 0.4 + 1.9 * 1);
	sim.addBody("Earth",   3.003e-6,  1.0,   0.4 + 1.9 * 2);
	sim.addBody("Mars",    3.227e-7,  1.524, 0.4 + 1.9 * 3);
	sim.addBody("Jupiter", 9.546e-4,  5.203, 0.4 + 1.9 * 4);
	sim.addBody("Saturn",  2.858e-4,  9.537, 0.4 + 1.9 * 5);

	sim.centerOfMass();
	rebase();
}

// Same as ofApp::update: `substeps` steps of size h, then one trail point per active body.
EMSCRIPTEN_KEEPALIVE void gs_advance(int substeps, float h){
	for(int i = 0; i < substeps; i++){
		sim.step(h);
	}
	for(int i = 0; i < sim.n; i++){
		if(sim.bodies[i].active == 1){
			sim.bodies[i].addTrailPoint();
		}
	}
}

EMSCRIPTEN_KEEPALIVE void gs_set_method(int m){ if(m >= 1 && m <= 3) sim.method = m; }
EMSCRIPTEN_KEEPALIVE int gs_method(){ return sim.method; }
EMSCRIPTEN_KEEPALIVE int gs_count(){ return sim.n; }
EMSCRIPTEN_KEEPALIVE float gs_time(){ return sim.time; }

// Edits (each one moves the energy baseline, like the keys in ofApp::keyPressed).
EMSCRIPTEN_KEEPALIVE void gs_double_mass(int i){ sim.setMass(i, sim.bodies[i].mass * 2); rebase(); }
EMSCRIPTEN_KEEPALIVE void gs_halve_mass(int i){ sim.setMass(i, sim.bodies[i].mass / 2); rebase(); }
EMSCRIPTEN_KEEPALIVE void gs_remove(int i){ sim.removeBody(i); rebase(); }
EMSCRIPTEN_KEEPALIVE void gs_restore(int i){ sim.restoreBody(i); rebase(); }

// Readout, as in ofApp::drawReadout.
EMSCRIPTEN_KEEPALIVE float gs_drift_energy(){ return (sim.totalEnergy() - E0) / fabs(E0); }
EMSCRIPTEN_KEEPALIVE float gs_drift_momentum(){ return (sim.angularMomentum() - L0) / fabs(L0); }

// Per-body state.
EMSCRIPTEN_KEEPALIVE int gs_active(int i){ return sim.bodies[i].active; }
EMSCRIPTEN_KEEPALIVE float gs_x(int i){ return sim.bodies[i].x; }
EMSCRIPTEN_KEEPALIVE float gs_y(int i){ return sim.bodies[i].y; }
EMSCRIPTEN_KEEPALIVE float gs_vx(int i){ return sim.bodies[i].vx; }
EMSCRIPTEN_KEEPALIVE float gs_vy(int i){ return sim.bodies[i].vy; }
EMSCRIPTEN_KEEPALIVE float gs_mass(int i){ return sim.bodies[i].mass; }
EMSCRIPTEN_KEEPALIVE float gs_mass0(int i){ return sim.bodies[i].mass0; }

// Trails: JS reads the float arrays straight out of wasm memory.
EMSCRIPTEN_KEEPALIVE int gs_trail_count(int i){ return sim.bodies[i].trailCount; }
EMSCRIPTEN_KEEPALIVE int gs_trail_x_ptr(int i){ return (int)(size_t)sim.bodies[i].trailX; }
EMSCRIPTEN_KEEPALIVE int gs_trail_y_ptr(int i){ return (int)(size_t)sim.bodies[i].trailY; }

// Used only by the check in verify.mjs: the report's test 1 (Sun + Earth, same setup as
// report_data/test_accuracy.cpp). out[0] = Earth-Sun distance, out[1] = dE/E, out[2] = dL/L.
EMSCRIPTEN_KEEPALIVE void gs_test_sun_earth(int method, float h, int steps, float *out){
	simulation s;
	s.n = 0; s.time = 0;
	s.addBody("Sun", 1, 0, 0);
	s.addBody("Earth", 3.003e-6f, 1.0f, 0.4f + 1.9f * 2);
	s.centerOfMass();
	s.method = method;
	float e0 = s.totalEnergy(), l0 = s.angularMomentum();
	for(int k = 0; k < steps; k++) s.step(h);
	out[0] = distance(s.bodies[0].x, s.bodies[0].y, s.bodies[1].x, s.bodies[1].y);
	out[1] = (s.totalEnergy() - e0) / fabs(e0);
	out[2] = (s.angularMomentum() - l0) / fabs(l0);
}

}
