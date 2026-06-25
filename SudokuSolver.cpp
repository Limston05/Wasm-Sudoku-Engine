#include <iostream>
#include <vector>
#include <emscripten.h>

using namespace std;

class SudokuSolver {
private:
    static const int BoardSize = 9;
    static const int CellSize = 3;
    
    vector<vector<int>> g;
    int TakenCol[BoardSize];
    int TakenRow[BoardSize];
    int TakenGrid[BoardSize/CellSize][BoardSize/CellSize];

    int getChoices(int row, int col) {
        int taken = TakenRow[row] | TakenCol[col] | TakenGrid[row/CellSize][col/CellSize];
        int nottaken = ((1 << (BoardSize + 1)) - 1) ^ taken;
        if (nottaken & 1) nottaken ^= 1;
        return nottaken;
    }

    void mergeAll(int ch, int row, int col) {
        g[row][col] = ch;
        TakenCol[col] |= (1 << ch);
        TakenRow[row] |= (1 << ch);
        TakenGrid[row/CellSize][col/CellSize] |= (1 << ch);
    }

    void revertAll(int ch, int row, int col) {
        g[row][col] = 0;
        TakenCol[col] &= ~(1 << ch);
        TakenRow[row] &= ~(1 << ch);
        TakenGrid[row/CellSize][col/CellSize] &= ~(1 << ch);
    }

    bool solveRec(int row, int col) {
        if (col == BoardSize) {
            return solveRec(row + 1, 0);
        }
        if (row == BoardSize) {
            return true; // We found a solution!
        }

        if (g[row][col] == 0) {
            int choices = getChoices(row, col);
            for (int ch = 1; ch <= BoardSize; ch++) {
                if (choices & (1 << ch)) {
                    mergeAll(ch, row, col);
                    if (solveRec(row, col + 1)) return true; // Early exit cascade
                    revertAll(ch, row, col);
                }
            }
            return false; // Exhausted choices, trigger backtrack
        } else {
            return solveRec(row, col + 1);
        }
    }

public:
    SudokuSolver() {
        fill(TakenCol, TakenCol + BoardSize, 0);
        fill(TakenRow, TakenRow + BoardSize, 0);
        for(int i = 0; i < BoardSize/CellSize; i++) {
            for(int j = 0; j < BoardSize/CellSize; j++) {
                TakenGrid[i][j] = 0;
            }
        }
    }

    bool solve(vector<vector<int>>& board) {
        g = board;
        
        for (int i = 0; i < BoardSize; i++) {
            for (int j = 0; j < BoardSize; j++) {
                if (g[i][j] != 0) {
                    mergeAll(g[i][j], i, j);
                }
            }
        }

        bool isSolved = solveRec(0, 0);
        
        if (isSolved) {
            board = g; 
        }
        return isSolved;
    }
};

// --- WebAssembly Bridge ---
extern "C" {
    EMSCRIPTEN_KEEPALIVE
    bool solve_sudoku(int* flat_board) {
        vector<vector<int>> board(9, vector<int>(9));
        
        // 1. Map 1D array to 2D vector
        for(int i = 0; i < 9; i++) {
            for(int j = 0; j < 9; j++) {
                board[i][j] = flat_board[i * 9 + j];
            }
        }

        // 2. Solve it using the engine
        SudokuSolver engine;
        bool result = engine.solve(board);

        // 3. Map 2D vector back to 1D array so JS can read it
        if (result) {
            for(int i = 0; i < 9; i++) {
                for(int j = 0; j < 9; j++) {
                    flat_board[i * 9 + j] = board[i][j];
                }
            }
        }
        
        return result;
    }
}