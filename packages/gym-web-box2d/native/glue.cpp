// Flat functions over Box2D for JavaScript. MIT, part of gym-web.
#include <Box2D/Box2D.h>
#include <cstdlib>
#define API(name) extern "C" __attribute__((export_name(#name)))
void operator delete(void *p, unsigned long) noexcept { free(p); }
void operator delete(void *p) noexcept { free(p); }

static float32 v[64];                 // vertices in, state out
static int32 ev[3 * 4096], nev;       // contact events since the last read: begin?, body A, body B
struct Listener : b2ContactListener {
  void add(int b, b2Contact *c) { if (nev < 4096) { int32 *e = ev + 3 * nev++; e[0] = b; e[1] = (int32)c->GetFixtureA()->GetBody(); e[2] = (int32)c->GetFixtureB()->GetBody(); } }
  void BeginContact(b2Contact *c) { add(1, c); }
  void EndContact(b2Contact *c) { add(0, c); }
};
struct World { b2World w; Listener l; World(const b2Vec2 &g) : w(g) {} };
static float32 hit;
struct Ray : b2RayCastCallback {
  float32 ReportFixture(b2Fixture *f, const b2Vec2 &, const b2Vec2 &, float32 fraction) { if (!(f->GetFilterData().categoryBits & 1)) return -1; hit = fraction; return fraction; }
};

API(buffer) float32 *buffer() { return v; }
API(events) int32 *events() { return ev; }
API(eventCount) int eventCount() { int n = nev; nev = 0; return n; }
API(worldNew) World *worldNew(float gx, float gy) { World *w = new (malloc(sizeof(World))) World(b2Vec2(gx, gy)); w->w.SetContactListener(&w->l); return w; }
API(worldDelete) void worldDelete(World *w) { w->~World(); free(w); }
API(worldStep) void worldStep(World *w, float dt, int vi, int pi) { w->w.Step(dt, vi, pi); }
API(bodyNew) b2Body *bodyNew(World *w, int dynamic, float x, float y, float angle) { b2BodyDef d; d.type = dynamic ? b2_dynamicBody : b2_staticBody; d.position.Set(x, y); d.angle = angle; return w->w.CreateBody(&d); }
API(bodyDelete) void bodyDelete(World *w, b2Body *b) { w->w.DestroyBody(b); }
static void fix(b2Body *b, b2Shape *s, float density, float friction, float restitution, int cat, int mask, int sensor) {
  b2FixtureDef d; d.shape = s; d.density = density; d.friction = friction; d.restitution = restitution; d.filter.categoryBits = cat; d.filter.maskBits = mask; d.isSensor = sensor; b->CreateFixture(&d);
}
// n vertices from the buffer; n = 2 makes an edge
API(fixPolygon) void fixPolygon(b2Body *b, int n, float density, float friction, float restitution, int cat, int mask, int sensor) {
  b2Vec2 p[16]; for (int i = 0; i < n; i++) p[i].Set(v[2 * i], v[2 * i + 1]);
  if (n == 2) { b2EdgeShape s; s.Set(p[0], p[1]); fix(b, &s, density, friction, restitution, cat, mask, sensor); }
  else { b2PolygonShape s; s.Set(p, n); fix(b, &s, density, friction, restitution, cat, mask, sensor); }
}
API(fixBox) void fixBox(b2Body *b, float hx, float hy, float density, float friction, float restitution, int cat, int mask) { b2PolygonShape s; s.SetAsBox(hx, hy); fix(b, &s, density, friction, restitution, cat, mask, 0); }
API(revolute) b2RevoluteJoint *revolute(World *w, b2Body *a, b2Body *b, float ax, float ay, float bx, float by, float ref, float lower, float upper, float torque, float speed) {
  b2RevoluteJointDef d; d.bodyA = a; d.bodyB = b; d.localAnchorA.Set(ax, ay); d.localAnchorB.Set(bx, by); d.referenceAngle = ref; d.enableLimit = d.enableMotor = true;
  d.lowerAngle = lower; d.upperAngle = upper; d.maxMotorTorque = torque; d.motorSpeed = speed; return (b2RevoluteJoint *)w->w.CreateJoint(&d);
}
API(jointAngle) float jointAngle(b2RevoluteJoint *j) { return j->GetJointAngle(); }
API(jointSpeed) float jointSpeed(b2RevoluteJoint *j) { return j->GetJointSpeed(); }
API(setMotorSpeed) void setMotorSpeed(b2RevoluteJoint *j, float s) { j->SetMotorSpeed(s); }
API(setMaxMotorTorque) void setMaxMotorTorque(b2RevoluteJoint *j, float t) { j->SetMaxMotorTorque(t); }
API(applyForce) void applyForce(b2Body *b, float x, float y) { b->ApplyForceToCenter(b2Vec2(x, y), true); }
API(applyTorque) void applyTorque(b2Body *b, float t) { b->ApplyTorque(t, true); }
API(applyImpulse) void applyImpulse(b2Body *b, float ix, float iy, float px, float py) { b->ApplyLinearImpulse(b2Vec2(ix, iy), b2Vec2(px, py), true); }
// x, y, angle, vx, vy, angular velocity, awake, sin, cos
API(bodyState) void bodyState(b2Body *b) {
  v[0] = b->GetPosition().x; v[1] = b->GetPosition().y; v[2] = b->GetAngle(); v[3] = b->GetLinearVelocity().x; v[4] = b->GetLinearVelocity().y; v[5] = b->GetAngularVelocity();
  v[6] = b->IsAwake(); v[7] = b->GetTransform().q.s; v[8] = b->GetTransform().q.c;
}
API(worldVector) void worldVector(b2Body *b, float x, float y) { b2Vec2 r = b->GetWorldVector(b2Vec2(x, y)); v[0] = r.x; v[1] = r.y; }
API(worldPoint) void worldPoint(b2Body *b, float x, float y) { b2Vec2 r = b2Mul(b->GetTransform(), b2Vec2(x, y)); v[0] = r.x; v[1] = r.y; }
API(rayCast) float rayCast(World *w, float x1, float y1, float x2, float y2) { Ray r; hit = 1; w->w.RayCast(&r, b2Vec2(x1, y1), b2Vec2(x2, y2)); return hit; }
// World coordinates of the k-th fixture, newest first; returns how many vertices
API(outline) int outline(b2Body *b, int k) {
  b2Fixture *f = b->GetFixtureList(); while (f && k--) f = f->GetNext(); if (!f) return 0;
  b2Vec2 p[16]; int n = 2;
  if (f->GetType() == b2Shape::e_edge) { b2EdgeShape *s = (b2EdgeShape *)f->GetShape(); p[0] = s->m_vertex1; p[1] = s->m_vertex2; }
  else { b2PolygonShape *s = (b2PolygonShape *)f->GetShape(); n = s->m_count; for (int i = 0; i < n; i++) p[i] = s->m_vertices[i]; }
  for (int i = 0; i < n; i++) { b2Vec2 r = b2Mul(b->GetTransform(), p[i]); v[2 * i] = r.x; v[2 * i + 1] = r.y; }
  return n;
}
