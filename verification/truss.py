"""
Reference truss solver + Howrah Bridge model generator.
Used to verify the JS implementation. Method of joints as a linear system.
"""
import numpy as np

class Truss:
    def __init__(self):
        self.joints = []     # list of (x, y)
        self.members = []    # list of (i, j)
        self.supports = {}   # joint_index -> (restrain_x: bool, restrain_y: bool)
        self.loads = {}      # joint_index -> (fx, fy)
        self.names = {}      # joint_index -> label

    def add_joint(self, x, y, name=None):
        self.joints.append((float(x), float(y)))
        idx = len(self.joints) - 1
        if name: self.names[idx] = name
        return idx

    def add_member(self, i, j):
        self.members.append((i, j))
        return len(self.members) - 1

    def add_support(self, j, rx, ry):
        self.supports[j] = (bool(rx), bool(ry))

    def add_load(self, j, fx, fy):
        px, py = self.loads.get(j, (0.0, 0.0))
        self.loads[j] = (px + fx, py + fy)

    def reaction_dofs(self):
        """Ordered list of (joint, axis) reaction unknowns."""
        out = []
        for j in sorted(self.supports):
            rx, ry = self.supports[j]
            if rx: out.append((j, 0))
            if ry: out.append((j, 1))
        return out

    def solve(self):
        nj, nm = len(self.joints), len(self.members)
        rdofs = self.reaction_dofs()
        nr = len(rdofs)
        neq = 2 * nj
        nunk = nm + nr

        A = np.zeros((neq, nunk))
        b = np.zeros(neq)

        # Member contributions. Unknown = axial force, +ve = TENSION.
        # A tension force in member (i,j) pulls joint i toward j.
        for m, (i, j) in enumerate(self.members):
            xi, yi = self.joints[i]
            xj, yj = self.joints[j]
            dx, dy = xj - xi, yj - yi
            L = np.hypot(dx, dy)
            if L < 1e-9:
                raise ValueError(f"Zero-length member {m}")
            cx, cy = dx / L, dy / L
            A[2*i + 0, m] += cx
            A[2*i + 1, m] += cy
            A[2*j + 0, m] -= cx
            A[2*j + 1, m] -= cy

        for k, (j, axis) in enumerate(rdofs):
            A[2*j + axis, nm + k] = 1.0

        for j, (fx, fy) in self.loads.items():
            b[2*j + 0] -= fx
            b[2*j + 1] -= fy

        # Determinacy / stability report
        rank = np.linalg.matrix_rank(A, tol=1e-8)
        report = {
            "joints": nj, "members": nm, "reactions": nr,
            "equations": neq, "unknowns": nunk, "rank": rank,
            "determinate": (nunk == neq and rank == neq),
            "degree": nunk - neq,   # >0 indeterminate, <0 unstable (mechanism)
            "rank_deficient": rank < min(neq, nunk),
        }

        x, *_ = np.linalg.lstsq(A, b, rcond=None)
        residual = A @ x - b
        report["max_residual"] = float(np.max(np.abs(residual))) if neq else 0.0

        forces = x[:nm]
        reactions = {}
        for k, (j, axis) in enumerate(rdofs):
            reactions.setdefault(j, [0.0, 0.0])[axis] = float(x[nm + k])
        return forces, reactions, report

    def check_global_equilibrium(self, reactions):
        """Independent check: sum Fx, Fy, M about origin == 0."""
        sfx = sfy = sm = 0.0
        for j, (fx, fy) in self.loads.items():
            x, y = self.joints[j]
            sfx += fx; sfy += fy; sm += x * fy - y * fx
        for j, (rx, ry) in reactions.items():
            x, y = self.joints[j]
            sfx += rx; sfy += ry; sm += x * ry - y * rx
        return sfx, sfy, sm

    def member_length(self, m):
        i, j = self.members[m]
        xi, yi = self.joints[i]; xj, yj = self.joints[j]
        return float(np.hypot(xj - xi, yj - yi))
