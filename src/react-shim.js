// Unico punto da cui il codice importa React: la compilazione lo usa come fabbrica JSX (React.createElement).
import * as R from 'react';
import * as RD from 'react-dom/client';
export const React = R.default || R;
export const {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useMemo,
  useCallback,
  useReducer,
  useContext,
  createContext,
  Fragment,
  memo,
} = R;
export const createRoot = RD.createRoot;
